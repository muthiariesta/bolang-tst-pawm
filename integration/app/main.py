"""Orkestrasi Rencana: layanan integrasi Bolang (Tugas 3).

Berjalan DI LUAR STB (VM/laptop). Aplikasi mobile memanggil layanan ini untuk data dari kelompok lain:
- Kisah & Kalender Budaya  -> GET /context/stories, GET /context/events
- Bandung Xplore           -> GET /context/food, POST /itineraries/{id}/meals (diteruskan ke Bolang API)
Bolang API (core di STB) hanya dipanggil untuk Katalog Tempat dan untuk menyimpan tempat makan ke itinerary.
"""
import logging
import time
from collections import defaultdict, deque
from datetime import date as Date, timedelta
from typing import List, Optional

from fastapi import APIRouter, FastAPI, Header, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import config, core_client, integrations
from .errors import AppError

log = logging.getLogger("bolang.integration")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

app = FastAPI(
    title="Bolang Orkestrasi Rencana", version=config.VERSION,
    description="Layanan integrasi (Orkestrasi Rencana) aplikasi Bolang: menggabungkan Bolang API (STB) dengan API Kisah & Kalender "
                "Budaya dan Bandung Xplore. Dipakai oleh aplikasi mobile Bolang; tidak perlu API key. "
                "Galat: `{\"error\":\"KODE\",\"message\":\"...\"}`.",
    docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST", "OPTIONS"],
                   allow_headers=["Authorization", "Content-Type"])
_hits: dict = defaultdict(deque)


def err(status, code, msg):
    return JSONResponse(status_code=status, content={"error": code, "message": msg})


@app.exception_handler(AppError)
async def _app_err(_, e: AppError):
    return err(e.status, e.code, e.message)


@app.exception_handler(RequestValidationError)
async def _val_err(_, e: RequestValidationError):
    first = e.errors()[0] if e.errors() else {}
    loc = ".".join(str(x) for x in first.get("loc", [])[1:])
    return err(422, "VALIDATION_ERROR", f"{loc}: {first.get('msg', 'input tidak valid')}" if loc else "Input tidak valid.")


@app.exception_handler(StarletteHTTPException)
async def _http_err(_, e: StarletteHTTPException):
    return err(e.status_code, "NOT_FOUND" if e.status_code == 404 else "HTTP_ERROR", str(e.detail))


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    if request.url.path.endswith(("/health", "/docs", "openapi.json")) or request.method == "OPTIONS":
        return await call_next(request)
    ip = (request.headers.get("cf-connecting-ip") or request.headers.get("x-real-ip")
          or (request.client.host if request.client else "?"))
    now, q = time.time(), _hits[ip]
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= config.RATE_LIMIT:
        return err(429, "RATE_LIMITED", f"Terlalu banyak permintaan. Maksimal {config.RATE_LIMIT} per menit.")
    q.append(now)
    return await call_next(request)


r = APIRouter()


@r.get("/health", tags=["system"])
def health():
    return {"status": "ok", "service": "bolang-integrasi", "version": config.VERSION,
            "core": config.CORE_API_URL, "partners": {"kisah-kalender-budaya": config.KISAH_API_URL,
                                                      "bandung-xplore": config.XPLORE_API_URL}}


@r.get("/context/events", tags=["kisah-kalender-budaya"], summary="Acara budaya")
def context_events(
    from_: Optional[Date] = Query(None, alias="from", description="YYYY-MM-DD, bawaan hari ini"),
    to: Optional[Date] = Query(None, description="YYYY-MM-DD, bawaan 3 hari dari hari ini"),
    region_code: Optional[str] = Query(None, pattern=r"^\d{2}(\.\d{2}){0,2}$", description="Awalan kode wilayah"),
    place_id: Optional[str] = Query(None, description="Acara di dekat tempat Bolang ini didahulukan"),
):
    """Acara budaya dari Kisah & Kalender Budaya. `place_id` diisi kalau lokasi acara berada dalam 1,5 km dari
    tempat di Katalog Tempat Bolang."""
    start = from_ or config.today()
    end = to or start + timedelta(days=3)
    if end < start or (end - start).days > 62:
        raise AppError(422, "VALIDATION_ERROR", "Rentang tanggal tidak valid (maksimal 62 hari).")
    return {"data": integrations.events(start, end, region_code, place_id), "source": "kisah-kalender-budaya"}


@r.get("/context/stories", tags=["kisah-kalender-budaya"], summary="Kisah & legenda")
def context_stories(region_codes: List[str] = Query(default=[], description="Awalan kode wilayah, boleh lebih dari satu"),
                    place_id: Optional[str] = Query(None, description="Kisah yang lokasinya dekat tempat ini ditaruh paling atas")):
    codes = [x.strip() for v in region_codes for x in v.split(",") if x.strip()]  # terima ?a&a maupun ?a=1,2
    return {"data": integrations.stories(codes, place_id), "source": "kisah-kalender-budaya"}


@r.get("/context/food", tags=["bandung-xplore"], summary="Kuliner di sekitar titik")
def context_food(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180),
                 radius_m: int = Query(3000, ge=200, le=20000), limit: int = Query(5, ge=1, le=20)):
    return {"data": integrations.food(lat, lon, radius_m, limit), "source": "bandung-xplore"}


class MealIn(BaseModel):
    xplore_id: int = Field(ge=1, description="ID tempat makan di Bandung Xplore (dari /context/food)", examples=[21])
    date: Optional[Date] = Field(default=None, description="Hari makan. Kosong = hari tempat after_place_id, atau hari pertama")
    after_place_id: Optional[str] = Field(default=None, description="Makan setelah tempat ini. Kosong = di akhir hari")
    visit_min: Optional[int] = Field(default=None, ge=20, le=240, description="Lama makan (menit). Kosong = dari Xplore, atau 60")


@r.post("/itineraries/{iid}/meals", tags=["bandung-xplore"],
        summary="Tambah tempat makan Bandung Xplore ke itinerary (JWT Bolang pemilik)")
def add_meal(iid: str, b: MealIn, authorization: Optional[str] = Header(None)):
    """Ambil data tempat makan dari Bandung Xplore, lalu teruskan ke `POST /itineraries/{id}/meals` di Bolang API
    dengan token pengguna yang sama. Balasannya itinerary dari Bolang API apa adanya (termasuk galatnya)."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise AppError(401, "UNAUTHORIZED", "Kirim header Authorization: Bearer <JWT Bolang>.")
    f = integrations.xplore_place(b.xplore_id)
    place = {"xplore_id": f["xplore_id"], "name": f["name"] or f"Tempat makan {f['xplore_id']}", "lat": f["lat"], "lon": f["lon"],
             "food_type": f.get("food_type"), "opening_hours": f["opening_hours"],
             "default_visit_min": min(max(int(f["default_visit_min"]), 20), 240)}
    body = {"place": place, "date": b.date.isoformat() if b.date else None, "after_place_id": b.after_place_id,
            "visit_min": b.visit_min}
    status, data = core_client.add_meal(iid, authorization, body)
    return JSONResponse(status_code=status, content=data)


for prefix in ("", "/api"):
    app.include_router(r, prefix=prefix)


@app.get("/", include_in_schema=False)
@app.get("/api", include_in_schema=False)
def root():
    return RedirectResponse("/api/docs")
