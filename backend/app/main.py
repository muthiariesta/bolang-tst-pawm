import json
import math
import re
import urllib.parse
import logging
import sqlite3
import time
import uuid
from collections import Counter, defaultdict, deque
from contextlib import asynccontextmanager
from datetime import date as Date, timedelta
from typing import Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from pathlib import Path
from pydantic import BaseModel, Field, field_validator
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import config, db, planner, security, services
from .errors import AppError

log = logging.getLogger("bolang")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")


@asynccontextmanager
async def lifespan(_):
    db.init()
    yield


DESC = """Penyusun itinerary wisata N hari di Bandung Raya, dengan Katalog Tempat sendiri.

**Akses**
- Baca publik (katalog, cuaca, rute, template): tanpa auth, 60 permintaan/menit per IP.
- Aksi pengguna (itinerary): `Authorization: Bearer <JWT>` dari `POST /api/auth/login`.
- Admin (tambah tempat, kelola API key): JWT akun berperan `admin`.
- Server ke server: header `X-API-Key: jr_...`, kuota 60/menit per key. Minta key ke tim Bolang.

Galat: `{"error":"KODE","message":"..."}`. Daftar: `{"data":[...],"page":1,"total":N}`."""

app = FastAPI(title="Bolang API", version=config.VERSION, description=DESC, lifespan=lifespan,
              docs_url=None, redoc_url=None, openapi_url="/api/openapi.json")
_hits: dict = defaultdict(deque)


def err(status, code, msg):
    return JSONResponse(status_code=status, content={"error": code, "message": msg})


@app.exception_handler(AppError)
async def _app_err(_, e: AppError):
    return err(e.status, e.code, e.message)


@app.exception_handler(RequestValidationError)
async def _val_err(_, e: RequestValidationError):
    f = e.errors()[0]
    where = ".".join(str(x) for x in f["loc"] if x not in ("body", "query", "path"))
    return err(422, "VALIDATION_ERROR", f"{where}: {f['msg']}" if where else f["msg"])


@app.exception_handler(StarletteHTTPException)
async def _http_err(_, e: StarletteHTTPException):
    codes = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}
    return err(e.status_code, codes.get(e.status_code, "ERROR"), str(e.detail))


@app.middleware("http")
async def api_key_and_rate_limit(request: Request, call_next):
    path = request.url.path
    if (path.endswith(("/health", "/docs", "/swagger", "openapi.json", "/photo")) or path in ("/api", "/api/")):
        return await call_next(request)
    key = request.headers.get("x-api-key")
    if key:
        with db.conn() as c:
            row = c.execute("SELECT id,name FROM api_keys WHERE key_hash=? AND active=1",
                            (security.hash_key(key),)).fetchone()
            if not row:
                return err(401, "INVALID_API_KEY", "X-API-Key tidak dikenal atau sudah dicabut.")
            c.execute("UPDATE api_keys SET last_used_at=? WHERE id=?", (db.now(), row["id"]))
        bucket = f"key:{row['id']}"
        log.info("api_client=%s %s %s", row["name"], request.method, path)
    else:
        ip = request.headers.get("x-real-ip") or (request.client.host if request.client else "?")
        bucket = f"ip:{ip}"
    now, q = time.time(), _hits[bucket]
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= config.RATE_LIMIT:
        return err(429, "RATE_LIMITED", f"Terlalu banyak permintaan. Maksimal {config.RATE_LIMIT} per menit.")
    q.append(now)
    return await call_next(request)


r = APIRouter()


# ================= system =================
@r.get("/health", tags=["system"])
def health():
    return {"status": "ok", "service": "bolang", "version": config.VERSION}


# ================= auth =================
class Register(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", examples=["kamu@contoh.id"])
    password: str = Field(min_length=8, max_length=72, examples=["rahasia123"])
    name: Optional[str] = Field(default=None, max_length=80)


class Login(BaseModel):
    email: str = Field(examples=["kamu@contoh.id"])
    password: str = Field(examples=["rahasia123"])


def user_out(u):
    """agent_id terisi kalau akun ini pemilik agen (pengajuan agen disetujui). Aplikasi memakainya untuk mode Agen."""
    with db.conn() as c:
        a = c.execute("SELECT id FROM agents WHERE user_id=?", (u["id"],)).fetchone()
    return {"id": u["id"], "email": u["email"], "name": u["name"], "role": u["role"], "agent_id": a["id"] if a else None}


@r.post("/auth/register", status_code=201, tags=["auth"], summary="Daftar akun (peran user)")
def register(b: Register):
    with db.conn() as c:
        try:
            cur = c.execute("INSERT INTO users(email,name,password_hash,role,created_at) VALUES(?,?,?,?,?)",
                            (b.email.lower(), b.name, security.hash_pw(b.password), "user", db.now()))
        except sqlite3.IntegrityError:
            raise AppError(400, "EMAIL_TAKEN", "Email sudah terdaftar.")
        return user_out(c.execute("SELECT * FROM users WHERE id=?", (cur.lastrowid,)).fetchone())


@r.post("/auth/login", tags=["auth"], summary="Masuk, menghasilkan JWT (berlaku 1 jam)")
def login(b: Login):
    with db.conn() as c:
        u = c.execute("SELECT * FROM users WHERE email=?", (b.email.lower(),)).fetchone()
    if not u or not security.check_pw(b.password, u["password_hash"]):
        raise AppError(401, "INVALID_CREDENTIALS", "Email atau password salah.")
    return {"token": security.make_token(u["id"], u["role"]), "token_type": "Bearer",
            "expires_in": config.JWT_TTL, "user": user_out(u)}


@r.get("/auth/me", tags=["auth"], summary="Profil pemilik token")
def me(user=Depends(security.current_user)):
    with db.conn() as c:
        u = c.execute("SELECT * FROM users WHERE id=?", (user["id"],)).fetchone()
    if not u:
        raise AppError(401, "UNAUTHORIZED", "Akun tidak ditemukan.")
    return user_out(u)


# ================= places =================
HOURS = r"^([01]\d|2[0-3]):[0-5]\d$"


class Photo(BaseModel):
    url: str = Field(pattern=r"^https://", examples=["https://upload.wikimedia.org/wikipedia/commons/x/xx/Contoh.jpg"])
    credit: Optional[str] = Field(default=None, max_length=200, examples=["Nama fotografer"])
    license: Optional[str] = Field(default=None, max_length=80, examples=["CC BY-SA 4.0"])
    source: Optional[str] = Field(default=None, max_length=300, description="Halaman asal foto")


def _check_hours(v):
    if v is None:
        return v
    if len(v) != 7:
        raise ValueError("opening_hours wajib berisi ketujuh hari (mon sampai sun)")
    import re
    for day, rng in v.items():
        if rng is None:
            continue
        if len(rng) != 2 or not all(re.match(HOURS, x) for x in rng) or rng[0] >= rng[1]:
            raise ValueError(f"jam {day} harus [HH:MM, HH:MM] dengan jam buka < jam tutup")
    return v


class PlaceIn(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9-]{3,60}$", examples=["kawah-putih"])
    name: str = Field(min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=500, description="Deskripsi singkat 1-2 kalimat")
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    region_code: str = Field(pattern=r"^\d{2}\.\d{2}\.\d{2}$", description="Kode kecamatan Kemendagri",
                             examples=["32.04.21"])
    category: str = Field(pattern=r"^[a-z0-9-]{3,40}$", examples=["kawah"])
    opening_hours: Dict[Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"], Optional[List[str]]] = Field(
        description="Per hari [buka, tutup] format HH:MM, null = tutup",
        examples=[{"mon": ["08:00", "17:00"], "tue": ["08:00", "17:00"], "wed": ["08:00", "17:00"],
                   "thu": ["08:00", "17:00"], "fri": None, "sat": ["07:00", "17:00"], "sun": ["07:00", "17:00"]}])
    default_visit_min: int = Field(ge=5, le=720)
    outdoor: bool

    photo: Optional[Photo] = None

    @field_validator("opening_hours")
    @classmethod
    def _hours(cls, v):
        return _check_hours(v)


class PlacePatch(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=500)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lon: Optional[float] = Field(default=None, ge=-180, le=180)
    region_code: Optional[str] = Field(default=None, pattern=r"^\d{2}\.\d{2}\.\d{2}$")
    category: Optional[str] = Field(default=None, pattern=r"^[a-z0-9-]{3,40}$")
    opening_hours: Optional[Dict[Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"], Optional[List[str]]]] = None
    default_visit_min: Optional[int] = Field(default=None, ge=5, le=720)
    outdoor: Optional[bool] = None
    photo: Optional[Photo] = None

    @field_validator("opening_hours")
    @classmethod
    def _hours(cls, v):
        return _check_hours(v)


@r.get("/places", tags=["places"], summary="Daftar tempat di Katalog Tempat")
def list_places(category: Optional[str] = None, region_code: Optional[str] = None,
                outdoor: Optional[bool] = None, page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100)):
    where, args = [], []
    if category:
        where.append("category=?"); args.append(category)
    if region_code:
        where.append("region_code LIKE ?"); args.append(region_code + "%")
    if outdoor is not None:
        where.append("outdoor=?"); args.append(int(outdoor))
    w = (" WHERE " + " AND ".join(where)) if where else ""
    with db.conn() as c:
        total = c.execute(f"SELECT COUNT(*) FROM places{w}", args).fetchone()[0]
        rows = c.execute(f"SELECT * FROM places{w} ORDER BY name LIMIT ? OFFSET ?",
                         args + [limit, (page - 1) * limit]).fetchall()
    return {"data": [db.place_dict(x) for x in rows], "page": page, "total": total}


@r.get("/places/{place_id}", tags=["places"], summary="Detail tempat")
def get_place(place_id: str):
    with db.conn() as c:
        row = c.execute("SELECT * FROM places WHERE id=?", (place_id,)).fetchone()
    if not row:
        raise AppError(404, "NOT_FOUND", "Tempat tidak ditemukan.")
    return db.place_dict(row)


@r.get("/places/{place_id}/photo", tags=["places"], summary="Foto tempat (disimpan di server)",
       response_class=FileResponse, responses={200: {"content": {"image/jpeg": {}}}})
def get_place_photo(place_id: str):
    """Foto tempat yang diunduh server dari `photo.url` lalu disimpan. Aplikasi mobile memakai ini karena
    Wikimedia menolak unduhan langsung dari aplikasi (403). Kredit dan lisensi tetap di field `photo`."""
    with db.conn() as c:
        row = c.execute("SELECT photo FROM places WHERE id=?", (place_id,)).fetchone()
    if not row:
        raise AppError(404, "NOT_FOUND", "Tempat tidak ditemukan.")
    photo = json.loads(row[0]) if row[0] else None
    if not photo or not photo.get("url"):
        raise AppError(404, "NOT_FOUND", "Tempat ini belum punya foto.")
    path, mime = services.cached_photo(place_id, photo["url"])
    return FileResponse(path, media_type=mime, headers={"Cache-Control": "public, max-age=604800"})


@r.post("/places", status_code=201, tags=["places"], summary="Tambah tempat (JWT admin)")
def add_place(p: PlaceIn, _=Depends(security.admin_user)):
    with db.conn() as c:
        try:
            db.insert_place(c, {**p.model_dump(), "verified": True})
        except sqlite3.IntegrityError:
            raise AppError(400, "PLACE_EXISTS", "ID tempat sudah dipakai.")
        return db.place_dict(c.execute("SELECT * FROM places WHERE id=?", (p.id,)).fetchone())


@r.patch("/places/{place_id}", tags=["places"], summary="Ubah data tempat, termasuk foto (JWT admin)")
def patch_place(place_id: str, p: PlacePatch, _=Depends(security.admin_user)):
    fields = p.model_dump(exclude_unset=True)
    if not fields:
        raise AppError(422, "VALIDATION_ERROR", "Tidak ada field yang diubah.")
    with db.conn() as c:
        if not c.execute("SELECT 1 FROM places WHERE id=?", (place_id,)).fetchone():
            raise AppError(404, "NOT_FOUND", "Tempat tidak ditemukan.")
        for k, v in fields.items():
            if k in ("opening_hours", "photo"):
                v = json.dumps(v) if v is not None else None
            elif k == "outdoor":
                v = int(bool(v))
            c.execute(f"UPDATE places SET {k}=? WHERE id=?", (v, place_id))
        c.execute("UPDATE places SET updated_at=? WHERE id=?", (db.now(), place_id))
        return db.place_dict(c.execute("SELECT * FROM places WHERE id=?", (place_id,)).fetchone())


@r.delete("/places/{place_id}", status_code=204, tags=["places"], summary="Hapus tempat dari katalog (JWT admin)")
def delete_place(place_id: str, _=Depends(security.admin_user)):
    """Tempat dihapus dari katalog dan dari semua template (template yang jadi kosong ikut terhapus).
    Itinerary pengguna yang sudah memuat tempat ini tetap bisa dibuka; `needs_refresh` menjadi true dan
    tempatnya hilang dari jadwal saat itinerary diubah atau dihitung ulang."""
    with db.conn() as c:
        if c.execute("DELETE FROM places WHERE id=?", (place_id,)).rowcount == 0:
            raise AppError(404, "NOT_FOUND", "Tempat tidak ditemukan.")
        for t in c.execute("SELECT id, place_ids FROM templates").fetchall():
            ids = json.loads(t["place_ids"])
            if place_id in ids:
                rest = [i for i in ids if i != place_id]
                if rest:
                    c.execute("UPDATE templates SET place_ids=? WHERE id=?", (json.dumps(rest), t["id"]))
                else:
                    c.execute("DELETE FROM templates WHERE id=?", (t["id"],))
    services.forget_photo(place_id)
    return Response(status_code=204)


# ================= route & weather =================
class Point(BaseModel):
    lat: float = Field(ge=-90, le=90, examples=[-6.8655593])
    lon: float = Field(ge=-180, le=180, examples=[107.6156121])


class RouteIn(BaseModel):
    from_: Point = Field(alias="from")
    to: Point
    mode: Literal["mobil", "motor", "walking", "driving"] = Field(
        default="mobil", description="mobil, motor, atau walking. driving = mobil (nama lama)")


FORECAST_DAYS = 16  # hari ini + 15 hari, batas prakiraan Open-Meteo


def weather_window(d: Date):
    t = config.today()
    return t <= d <= t + timedelta(days=FORECAST_DAYS - 1)


@r.get("/weather", tags=["route & weather"],
       summary="Prakiraan cuaca harian (Open-Meteo, cache 30 menit)",
       description="Satu tanggal mengembalikan satu objek. Dengan `end_date`, hasilnya `{\"days\": [...]}`. "
                   "Tanggal valid: hari ini sampai 15 hari ke depan (WIB). Di luar itu: 422 DATE_OUT_OF_RANGE.")
def get_weather(lat: float = Query(ge=-90, le=90, examples=[-6.9211]),
                lon: float = Query(ge=-180, le=180, examples=[107.6094]),
                date: Date = Query(..., description="YYYY-MM-DD, WIB"),
                end_date: Optional[Date] = Query(None, description="Opsional, untuk rentang beberapa hari")):
    last = end_date or date
    if last < date:
        raise AppError(422, "VALIDATION_ERROR", "end_date tidak boleh sebelum date.")
    if not (weather_window(date) and weather_window(last)):
        raise AppError(422, "DATE_OUT_OF_RANGE",
                       f"Prakiraan hanya tersedia dari hari ini sampai {FORECAST_DAYS - 1} hari ke depan.")
    days = services.weather_range(lat, lon, date.isoformat(), last.isoformat())
    return {"days": days} if end_date else days[0]


@r.post("/route/estimate", tags=["route & weather"], summary="Estimasi jarak & waktu tempuh (OSRM, fallback garis lurus)")
def route_estimate(b: RouteIn):
    """Jarak dan geometri dari OSRM. Waktu tempuh mobil dikali 1,5 dan motor 1,2 sebagai perkiraan kemacetan
    Bandung, karena OSRM menghitung jalan kosong."""
    leg = services.route(b.from_.lat, b.from_.lon, b.to.lat, b.to.lon, b.mode)
    return {**leg, "distance_km": round(leg["distance_m"] / 1000, 1), "duration_min": round(leg["duration_s"] / 60)}


# ================= itineraries =================
class ItineraryIn(BaseModel):
    place_ids: List[str] = Field(min_length=1, max_length=30, examples=[["curug-dago", "museum-geologi", "trans-studio-bandung"]])
    start_point: Point
    start_date: Date
    days: int = Field(default=1, ge=1, le=7)
    travel_mode: Literal["mobil", "motor", "walking", "driving"] = Field(
        default="mobil", description="mobil, motor, atau walking. driving = mobil (nama lama)")
    day_start: str = Field(default="08:00", pattern=HOURS)
    max_hours: int = Field(default=10, ge=1, le=12)
    visit_min: Dict[str, int] = Field(default_factory=dict, description="Ubah lama kunjungan per place_id (menit, 20-720)")
    agent_id: Optional[str] = Field(default=None, description="Agen pemandu/transportasi yang dipilih (GET /agents)")


class ItineraryPatch(BaseModel):
    order: Optional[List[str]] = Field(default=None, description="Urutan baru place_ids (semua tempat)")
    locked: Optional[List[str]] = Field(default=None, description="place_ids yang dikunci posisinya")
    status: Optional[Literal["draft", "selesai"]] = None
    agent_id: Optional[str] = Field(default=None, description="Pilih agen (GET /agents). null = batalkan pilihan")


class AddPlaceIn(BaseModel):
    place_id: str = Field(examples=["curug-dago"])
    after_place_id: Optional[str] = Field(default=None, description="Taruh setelah tempat ini. Kosong = di akhir")


DAY_KEYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


class MealPlace(BaseModel):
    """Salinan data tempat makan Bandung Xplore. Diisi oleh layanan integrasi Bolang, bukan diambil oleh core."""
    xplore_id: int = Field(ge=1, examples=[21])
    name: str = Field(min_length=1, max_length=120, examples=["Pasar Cihapit"])
    lat: float = Field(ge=-90, le=90, examples=[-6.9055])
    lon: float = Field(ge=-180, le=180, examples=[107.6255])
    food_type: Optional[str] = Field(default=None, max_length=60, examples=["Makanan berat"])
    opening_hours: Dict[str, Optional[List[str]]] = Field(description="Kunci mon sampai sun, nilai [buka, tutup] atau null")
    default_visit_min: int = Field(default=60, ge=20, le=240)

    @field_validator("opening_hours")
    @classmethod
    def _hours(cls, v):
        if set(v) != set(DAY_KEYS):
            raise ValueError("opening_hours wajib berisi mon sampai sun")
        return _check_hours(v)


class AddMealIn(BaseModel):
    place: MealPlace = Field(description="Data tempat makan. Aplikasi memanggil POST /itineraries/{id}/meals di layanan "
                             "integrasi (cukup kirim xplore_id); layanan itu yang mengisi field ini lalu meneruskan ke core")
    date: Optional[Date] = Field(default=None, description="Hari makan. Kosong = hari tempat after_place_id, atau hari pertama")
    after_place_id: Optional[str] = Field(default=None, description="Makan setelah tempat ini. Kosong = di akhir hari")
    visit_min: Optional[int] = Field(default=None, ge=20, le=240, description="Lama makan (menit, 20-240). Kosong = "
                                     "default_visit_min tempatnya")


MAX_MEALS = 10
MIN_VISIT, MAX_VISIT = 20, 720  # batas lama kunjungan per stop di itinerary (menit)


def _weather_or_none(lat, lon, d):
    if not weather_window(Date.fromisoformat(d)):
        return None
    try:
        return services.weather(lat, lon, d)
    except AppError:
        return None


def _meal_inputs(meals: list) -> list:
    return [{"date": m["date"], "after_place_id": m.get("after_place_id"), "visit_min": m["visit_min"],
             "place": {**m["place"], "meal_id": m["id"]}} for m in meals]


def _compute(params: dict, seq_ids: list, locked: list, catalog: dict, use_nn: bool, meals=()):
    places = [catalog[i] for i in seq_ids if i in catalog]
    start = params["start_point"]
    if use_nn:
        locked_pos = {pid: seq_ids.index(pid) for pid in locked}
        places = planner.order(places, start, locked_pos)
    day_plans, unscheduled = planner.schedule(
        places, start=start, start_date=Date.fromisoformat(params["start_date"]), days=params["days"],
        mode=params["travel_mode"], day_start=params["day_start"], max_hours=params["max_hours"],
        visit_min=params["visit_min"], locked=set(locked), catalog=catalog,
        route_fn=services.route, weather_fn=_weather_or_none, captured_at=db.now(), meals=_meal_inputs(meals))
    return [p["id"] for p in places], {"day_plans": day_plans, "unscheduled": unscheduled}


def _agent_brief(agent_id):
    """Ringkasan agen untuk ditampilkan di itinerary. None kalau agen sudah dihapus."""
    if not agent_id:
        return None
    with db.conn() as c:
        a = c.execute("SELECT * FROM agents WHERE id=?", (agent_id,)).fetchone()
    if not a:
        return None
    a = db.agent_dict(a)
    return _agent_public(a)


def _out(row, catalog):
    plan = json.loads(row["plan"])
    return {"id": row["id"], "owner_id": row["owner_id"], "status": row["status"], **json.loads(row["params"]),
            "order": json.loads(row["order_ids"]), "locked": json.loads(row["locked_ids"]),
            "needs_refresh": planner.needs_refresh(plan, catalog), **plan,
            "meals": [{k: m[k] for k in ("id", "xplore_id", "date", "after_place_id", "visit_min")}
                      | {"name": m["place"]["name"], "food_type": m["place"].get("food_type"), "source": "bandung-xplore"}
                      for m in json.loads(row["meals"] or "[]")],
            "agent": _agent_brief(row["agent_id"]),
            "created_at": row["created_at"], "updated_at": row["updated_at"]}


def _load_owned(c, iid, user):
    row = c.execute("SELECT * FROM itineraries WHERE id=?", (iid,)).fetchone()
    if not row:
        raise AppError(404, "NOT_FOUND", "Itinerary tidak ditemukan.")
    security.ensure_owner(user, row["owner_id"])
    return row


@r.post("/itineraries", status_code=201, tags=["itineraries"], summary="Buat itinerary N hari (JWT)")
def create_itinerary(b: ItineraryIn, user=Depends(security.current_user)):
    if len(set(b.place_ids)) != len(b.place_ids):
        raise AppError(422, "VALIDATION_ERROR", "place_ids tidak boleh berulang.")
    if b.start_date < config.today():
        raise AppError(422, "DATE_OUT_OF_RANGE", "Tanggal mulai tidak boleh di masa lalu.")
    if any(not MIN_VISIT <= v <= MAX_VISIT for v in b.visit_min.values()):
        raise AppError(422, "VALIDATION_ERROR", f"Lama kunjungan harus {MIN_VISIT} sampai {MAX_VISIT} menit.")
    with db.conn() as c:
        catalog = db.all_places(c)
        missing = [i for i in b.place_ids if i not in catalog]
        if missing:
            raise AppError(404, "PLACE_NOT_FOUND", f"Tempat tidak ada di katalog: {', '.join(missing)}")
        params = {"start_point": b.start_point.model_dump(), "start_date": b.start_date.isoformat(), "days": b.days,
                  "travel_mode": services.normalize_mode(b.travel_mode), "day_start": b.day_start, "max_hours": b.max_hours,
                  "visit_min": b.visit_min}
        order, plan = _compute(params, b.place_ids, [], catalog, use_nn=True)
        iid, ts = uuid.uuid4().hex[:12], db.now()
        if b.agent_id:
            _get_agent(c, b.agent_id)
        c.execute("INSERT INTO itineraries(id,owner_id,status,params,order_ids,locked_ids,plan,created_at,updated_at,"
                  "agent_id) VALUES(?,?,?,?,?,?,?,?,?,?)",
                  (iid, user["id"], "draft", json.dumps(params), json.dumps(order), "[]", json.dumps(plan), ts, ts,
                   b.agent_id))
        if b.agent_id:
            _lead(c, b.agent_id, "select", user["id"], iid)
        return _out(c.execute("SELECT * FROM itineraries WHERE id=?", (iid,)).fetchone(), catalog)


@r.get("/itineraries", tags=["itineraries"], summary="Daftar itinerary milik sendiri (JWT)")
def my_itineraries(page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100), user=Depends(security.current_user)):
    with db.conn() as c:
        total = c.execute("SELECT COUNT(*) FROM itineraries WHERE owner_id=?", (user["id"],)).fetchone()[0]
        rows = c.execute("SELECT id,status,params,created_at FROM itineraries WHERE owner_id=? "
                         "ORDER BY created_at DESC LIMIT ? OFFSET ?", (user["id"], limit, (page - 1) * limit)).fetchall()
    data = [{"id": x["id"], "status": x["status"], "start_date": json.loads(x["params"])["start_date"],
             "days": json.loads(x["params"])["days"], "created_at": x["created_at"]} for x in rows]
    return {"data": data, "page": page, "total": total}


@r.get("/itineraries/{iid}", tags=["itineraries"], summary="Detail itinerary (JWT pemilik)")
def get_itinerary(iid: str, user=Depends(security.current_user)):
    with db.conn() as c:
        row = _load_owned(c, iid, user)
        return _out(row, db.all_places(c))


@r.patch("/itineraries/{iid}", tags=["itineraries"], summary="Ubah urutan, kunci stop, atau status (JWT pemilik)")
def patch_itinerary(iid: str, b: ItineraryPatch, user=Depends(security.current_user)):
    with db.conn() as c:
        row = _load_owned(c, iid, user)
        catalog = db.all_places(c)
        params = json.loads(row["params"])
        order, locked, plan = json.loads(row["order_ids"]), json.loads(row["locked_ids"]), json.loads(row["plan"])
        recompute = False
        if b.order is not None:
            if sorted(b.order) != sorted(order):
                raise AppError(422, "INVALID_ORDER", "order harus berisi semua place_ids itinerary ini, masing-masing sekali.")
            order, recompute = b.order, True
        if b.locked is not None:
            bad = [x for x in b.locked if x not in order]
            if bad:
                raise AppError(422, "VALIDATION_ERROR", f"locked berisi tempat di luar itinerary: {', '.join(bad)}")
            locked, recompute = b.locked, True
        meals = json.loads(row["meals"] or "[]")
        if recompute:
            # urutan manual dihormati; hanya perubahan kunci (tanpa order baru) yang mengurutkan ulang stop tak terkunci
            order, plan = _compute(params, order, locked, catalog, use_nn=b.order is None and b.locked is not None,
                                   meals=meals)
        status = b.status or row["status"]
        agent_id = row["agent_id"]
        if "agent_id" in b.model_fields_set and b.agent_id != agent_id:
            if b.agent_id:
                _get_agent(c, b.agent_id)
                _lead(c, b.agent_id, "select", user["id"], iid)
            agent_id = b.agent_id
            c.execute("UPDATE itineraries SET agent_id=? WHERE id=?", (agent_id, iid))
        c.execute("UPDATE itineraries SET status=?,params=?,order_ids=?,locked_ids=?,plan=?,meals=?,updated_at=? WHERE id=?",
                  (status, json.dumps(params), json.dumps(order), json.dumps(locked), json.dumps(plan),
                   json.dumps(meals), db.now(), iid))
        return _out(c.execute("SELECT * FROM itineraries WHERE id=?", (iid,)).fetchone(), catalog)


def _save_recomputed(c, row, iid, catalog, *, order=None, locked=None, params=None, meals=None):
    """Simpan perubahan isi itinerary lalu hitung ulang jadwalnya dengan urutan yang ada (tanpa diacak ulang)."""
    params = params if params is not None else json.loads(row["params"])
    order = order if order is not None else json.loads(row["order_ids"])
    locked = locked if locked is not None else json.loads(row["locked_ids"])
    meals = meals if meals is not None else json.loads(row["meals"] or "[]")
    order, plan = _compute(params, order, locked, catalog, use_nn=False, meals=meals)
    c.execute("UPDATE itineraries SET params=?,order_ids=?,locked_ids=?,plan=?,meals=?,updated_at=? WHERE id=?",
              (json.dumps(params), json.dumps(order), json.dumps(locked), json.dumps(plan), json.dumps(meals),
               db.now(), iid))
    return _out(c.execute("SELECT * FROM itineraries WHERE id=?", (iid,)).fetchone(), catalog)


@r.delete("/itineraries/{iid}", status_code=204, tags=["itineraries"], summary="Hapus itinerary (JWT pemilik)")
def delete_itinerary(iid: str, user=Depends(security.current_user)):
    """Template yang pernah dibagikan dari itinerary ini tetap ada, karena isinya sudah tanpa data pribadi."""
    with db.conn() as c:
        _load_owned(c, iid, user)
        c.execute("UPDATE templates SET source_itinerary_id=NULL WHERE source_itinerary_id=?", (iid,))
        c.execute("DELETE FROM itineraries WHERE id=?", (iid,))
    return Response(status_code=204)


@r.post("/itineraries/{iid}/places", tags=["itineraries"], summary="Tambah tempat dari katalog ke itinerary (JWT pemilik)")
def add_place_to_itinerary(iid: str, b: AddPlaceIn, user=Depends(security.current_user)):
    with db.conn() as c:
        row = _load_owned(c, iid, user)
        catalog = db.all_places(c)
        order = json.loads(row["order_ids"])
        if b.place_id not in catalog:
            raise AppError(404, "PLACE_NOT_FOUND", f"Tempat tidak ada di katalog: {b.place_id}")
        if b.place_id in order:
            raise AppError(400, "ALREADY_IN_ITINERARY", "Tempat ini sudah ada di itinerary.")
        if len(order) >= 30:
            raise AppError(400, "TOO_MANY_PLACES", "Itinerary maksimal berisi 30 tempat.")
        if b.after_place_id and b.after_place_id not in order:
            raise AppError(422, "VALIDATION_ERROR", "after_place_id harus tempat yang ada di itinerary ini.")
        i = order.index(b.after_place_id) + 1 if b.after_place_id else len(order)
        return _save_recomputed(c, row, iid, catalog, order=order[:i] + [b.place_id] + order[i:])


@r.post("/itineraries/{iid}/meals", tags=["itineraries"],
        summary="Tambah tempat makan ke itinerary (JWT pemilik, dipanggil lewat layanan integrasi)")
def add_meal(iid: str, b: AddMealIn, user=Depends(security.current_user)):
    """Core tidak memanggil Bandung Xplore. Layanan integrasi mengambil data tempat makannya, lalu meneruskan
    permintaan ini dengan field `place`. Datanya disimpan sebagai salinan, jadi itinerary tetap bisa dibuka walaupun
    layanan Xplore atau layanan integrasi sedang mati. Stopnya ditandai `source: bandung-xplore`."""
    with db.conn() as c:
        row = _load_owned(c, iid, user)
        params, order = json.loads(row["params"]), json.loads(row["order_ids"])
        plan, meals = json.loads(row["plan"]), json.loads(row["meals"] or "[]")
        if len(meals) >= MAX_MEALS:
            raise AppError(400, "TOO_MANY_MEALS", f"Maksimal {MAX_MEALS} tempat makan per itinerary.")
        if b.after_place_id and b.after_place_id not in order:
            raise AppError(422, "VALIDATION_ERROR", "after_place_id harus tempat yang ada di itinerary ini.")
        first = Date.fromisoformat(params["start_date"])
        dates = [(first + timedelta(days=i)).isoformat() for i in range(params["days"])]
        if b.date:
            day = b.date.isoformat()
        else:
            day = next((d["date"] for d in plan["day_plans"]
                        if any(s["place_snapshot"]["id"] == b.after_place_id for s in d["stops"])), dates[0])
        if day not in dates:
            raise AppError(422, "DATE_OUT_OF_RANGE", "Tanggal makan harus di dalam tanggal itinerary ini.")
        if any(m["xplore_id"] == b.place.xplore_id and m["date"] == day for m in meals):
            raise AppError(400, "ALREADY_IN_ITINERARY", "Tempat makan ini sudah ada di hari yang sama.")
        mp = b.place
        place = {"id": f"xplore:{mp.xplore_id}", "xplore_id": mp.xplore_id, "name": mp.name, "lat": mp.lat,
                 "lon": mp.lon, "region_code": None, "category": "kuliner", "food_type": mp.food_type,
                 "outdoor": False, "opening_hours": mp.opening_hours, "default_visit_min": mp.default_visit_min,
                 "source": "bandung-xplore"}
        meals.append({"id": "m_" + uuid.uuid4().hex[:8], "xplore_id": place["xplore_id"], "date": day,
                      "after_place_id": b.after_place_id, "visit_min": b.visit_min or place["default_visit_min"],
                      "place": place})
        return _save_recomputed(c, row, iid, db.all_places(c), meals=meals)


@r.post("/itineraries/{iid}/share", status_code=201, tags=["templates"],
        summary="Bagikan itinerary berstatus selesai sebagai template (JWT pemilik)")
def share_itinerary(iid: str, user=Depends(security.current_user)):
    with db.conn() as c:
        row = _load_owned(c, iid, user)
        if row["status"] != "selesai":
            raise AppError(400, "NOT_FINISHED", "Hanya itinerary berstatus selesai yang bisa dibagikan.")
        existing = c.execute("SELECT * FROM templates WHERE source_itinerary_id=?", (iid,)).fetchone()
        plan, params = json.loads(row["plan"]), json.loads(row["params"])
        meals = _template_meals(plan, params, json.loads(row["meals"] or "[]"))
        if not existing:
            ids = [s["place_snapshot"]["id"] for d in plan["day_plans"] for s in d["stops"]
                   if not s["place_snapshot"].get("source")]  # stop kuliner Xplore disimpan terpisah (meals)
            c.execute("INSERT INTO templates(id,source_itinerary_id,days,place_ids,featured,partner_label,created_at,meals)"
                      " VALUES(?,?,?,?,?,?,?,?)",
                      (uuid.uuid4().hex[:12], iid, params["days"], json.dumps(ids), 0, None, db.now(), json.dumps(meals)))
        elif meals and not json.loads(existing["meals"] or "[]"):
            # template yang dibagikan sebelum kolom meals ada: bagikan ulang untuk menambahkan tempat makannya
            c.execute("UPDATE templates SET meals=? WHERE id=?", (json.dumps(meals), existing["id"]))
        existing = c.execute("SELECT * FROM templates WHERE source_itinerary_id=?", (iid,)).fetchone()
        return _template_out(existing, db.all_places(c))


# ================= templates =================
def _template_meals(plan: dict, params: dict, meals: list) -> list:
    """Semua tempat makan Bandung Xplore di itinerary (terjadwal maupun tidak), untuk template: tanpa tanggal
    (diganti hari ke-), tanpa data pribadi. Aplikasi menambahkannya lagi lewat POST /itineraries/{id}/meals saat
    template dipakai, dan jadwalnya dipilih ulang dari jam buka tempat makan."""
    first = Date.fromisoformat(params["start_date"])
    out = []
    for m in meals:
        p = m.get("place") or {}
        out.append({"xplore_id": m["xplore_id"], "name": p.get("name"), "food_type": p.get("food_type"),
                    "day": (Date.fromisoformat(m["date"]) - first).days + 1, "after_place_id": m.get("after_place_id"),
                    "visit_min": m.get("visit_min")})
    return out


def _template_out(t, catalog):
    ids = json.loads(t["place_ids"])
    return {"id": t["id"], "source_itinerary_id": t["source_itinerary_id"], "days": t["days"], "place_ids": ids,
            "places": [{"id": i, "name": catalog[i]["name"] if i in catalog else None} for i in ids],
            "title": t["title"], "description": t["description"],
            "meals": json.loads(t["meals"] or "[]") if "meals" in t.keys() else [],
            "featured": bool(t["featured"]), "partner_label": t["partner_label"],
            "sponsored": t["partner_label"] is not None, "created_at": t["created_at"]}


@r.get("/templates", tags=["templates"], summary="Template publik (tanpa data pribadi)")
def list_templates(place_id: Optional[str] = None, days: Optional[int] = Query(None, ge=1, le=7),
                   q: Optional[str] = Query(None, min_length=2, max_length=60,
                                            description="Cari nama tempat yang dilewati atau judul template"),
                   page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100)):
    with db.conn() as c:
        catalog = db.all_places(c)
        rows = c.execute("SELECT * FROM templates ORDER BY created_at DESC").fetchall()

    def hit(t):
        if not q:
            return True
        words = [catalog[i]["name"] for i in json.loads(t["place_ids"]) if i in catalog] + [t["title"] or ""]
        return q.lower() in " ".join(words).lower()
    items = [t for t in rows if (place_id is None or place_id in json.loads(t["place_ids"]))
             and (days is None or t["days"] == days) and hit(t)]
    return {"data": [_template_out(t, catalog) for t in items[(page - 1) * limit: page * limit]],
            "page": page, "total": len(items)}


# ================= agen pemandu & transportasi =================
SERVICES = Literal["pemandu", "transportasi"]
WA = r"^\+?[0-9 -]{9,20}$"


def _normalize_wa(v: str) -> str:
    d = re.sub(r"\D", "", v)
    if d.startswith("0"):
        d = "62" + d[1:]
    if not 10 <= len(d) <= 15:
        raise AppError(422, "VALIDATION_ERROR", "Nomor WhatsApp tidak valid.")
    return d


AGENT_COLS = ("name", "whatsapp", "services", "vehicle", "capacity", "price_guide_per_hour",
              "price_transport_per_hour", "min_hours")
GUIDE_FIELDS = ("price_guide_per_hour",)
TRANSPORT_FIELDS = ("vehicle", "capacity", "price_transport_per_hour")
FIELD_LABEL = {"price_guide_per_hour": "tarif pemandu per jam", "vehicle": "kendaraan", "capacity": "kapasitas",
               "price_transport_per_hour": "tarif transportasi per jam"}
LEGACY_HOURS = 8  # harga per hari versi lama dianggap 8 jam kerja
PRICE = dict(ge=0, le=10_000_000)


class AgentIn(BaseModel):
    """Isi form "Tambah Agen Wisata" atau pengajuan agen. Agen melayani semua rencana; agen sendiri yang menolak
    pesanan di luar jangkauannya. Field pemandu wajib kalau layanan pemandu dipilih, field transportasi wajib
    kalau layanan transportasi dipilih; field layanan yang tidak dipilih dikosongkan otomatis."""
    name: str = Field(min_length=2, max_length=80, description="Nama agen atau usaha", examples=["Sora Trip Bandung"])
    whatsapp: str = Field(pattern=WA, description="Nomor WhatsApp usaha", examples=["0812-2345-6789"])
    services: List[SERVICES] = Field(min_length=1, description="pemandu, transportasi, atau keduanya",
                                     examples=[["pemandu", "transportasi"]])
    vehicle: Optional[str] = Field(default=None, min_length=2, max_length=40, description="Wajib untuk transportasi",
                                   examples=["Mobil"])
    capacity: Optional[int] = Field(default=None, ge=1, le=60, description="Jumlah orang. Wajib untuk transportasi",
                                    examples=[6])
    price_guide_per_hour: Optional[int] = Field(default=None, **PRICE, description="Rupiah per jam. Wajib untuk pemandu",
                                                examples=[30000])
    price_transport_per_hour: Optional[int] = Field(default=None, **PRICE,
                                                    description="Rupiah per jam. Wajib untuk transportasi",
                                                    examples=[50000])
    min_hours: int = Field(default=4, ge=1, le=12, description="Minimal jam yang ditagih per hari perjalanan",
                           examples=[4])
    price_guide_per_day: Optional[int] = Field(default=None, ge=0, le=100_000_000, deprecated=True,
                                               description="Versi lama. Dibagi 8 jam kalau tarif per jam kosong")
    price_transport: Optional[int] = Field(default=None, ge=0, le=100_000_000, deprecated=True,
                                           description="Versi lama (per hari). Dibagi 8 jam kalau tarif per jam kosong")


class AgentPatch(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    whatsapp: Optional[str] = Field(default=None, pattern=WA)
    services: Optional[List[SERVICES]] = Field(default=None, min_length=1)
    vehicle: Optional[str] = Field(default=None, min_length=2, max_length=40)
    capacity: Optional[int] = Field(default=None, ge=1, le=60)
    price_guide_per_hour: Optional[int] = Field(default=None, **PRICE)
    price_transport_per_hour: Optional[int] = Field(default=None, **PRICE)
    min_hours: Optional[int] = Field(default=None, ge=1, le=12)
    price_guide_per_day: Optional[int] = Field(default=None, ge=0, le=100_000_000, deprecated=True)
    price_transport: Optional[int] = Field(default=None, ge=0, le=100_000_000, deprecated=True)


def _from_legacy(d: dict) -> dict:
    """Terima field harga per hari dari aplikasi versi lama, ubah ke tarif per jam."""
    for old, new in (("price_guide_per_day", "price_guide_per_hour"), ("price_transport", "price_transport_per_hour")):
        v = d.pop(old, None)
        if v is not None and d.get(new) is None:
            d[new] = int(v / LEGACY_HOURS / 1000 + 0.5) * 1000  # setengah dibulatkan ke atas, sama dengan ROUND SQLite
    return d


def _clean_agent(d: dict) -> dict:
    """Kosongkan field layanan yang tidak dipilih, lalu pastikan field layanan yang dipilih terisi."""
    d = _from_legacy(d)
    if not d.get("services"):
        raise AppError(422, "VALIDATION_ERROR", "services tidak boleh kosong.")
    d["services"] = sorted(set(d["services"]))
    for svc, fields in (("pemandu", GUIDE_FIELDS), ("transportasi", TRANSPORT_FIELDS)):
        if svc not in d["services"]:
            for f in fields:
                d[f] = None
            continue
        missing = [FIELD_LABEL[f] for f in fields if d.get(f) is None]
        if missing:
            raise AppError(422, "VALIDATION_ERROR", f"Layanan {svc} wajib mengisi " + ", ".join(missing) + ".")
    for k in ("name", "whatsapp"):
        if not d.get(k):
            raise AppError(422, "VALIDATION_ERROR", f"{k} tidak boleh kosong.")
    d["whatsapp"] = _normalize_wa(d["whatsapp"])
    d["min_hours"] = d.get("min_hours") or 4
    return d


def _agent_row_values(d: dict) -> list:
    """Nilai kolom AGENT_COLS, lalu dua kolom harga per hari versi lama (tarif per jam x 8) untuk klien lama."""
    vals = [json.dumps(d[k]) if k == "services" else d.get(k) for k in AGENT_COLS]
    legacy = [None if d.get(k) is None else d[k] * LEGACY_HOURS for k in ("price_guide_per_hour", "price_transport_per_hour")]
    return vals + legacy


AGENT_WRITE_COLS = AGENT_COLS + ("price_guide_per_day", "price_transport")


class ContactIn(BaseModel):
    itinerary_id: Optional[str] = Field(default=None, description="Isi pesan WhatsApp diambil dari itinerary ini")
    people: Optional[int] = Field(default=None, ge=1, le=50, description="Jumlah orang")


def _get_agent(c, agent_id):
    a = c.execute("SELECT * FROM agents WHERE id=?", (agent_id,)).fetchone()
    if not a:
        raise AppError(404, "AGENT_NOT_FOUND", "Agen tidak ditemukan.")
    return db.agent_dict(a)


def _lead(c, agent_id, kind, user_id=None, itinerary_id=None):
    c.execute("INSERT INTO agent_leads(agent_id,kind,user_id,itinerary_id,created_at) VALUES(?,?,?,?,?)",
              (agent_id, kind, user_id, itinerary_id, db.now()))


PUBLIC_AGENT_KEYS = ("id", "name", "services", "vehicle", "capacity", "price_guide_per_hour",
                     "price_transport_per_hour", "min_hours", "price_guide_per_day", "price_transport")


def _agent_public(a):
    """Data agen untuk pengguna. Nomor WhatsApp tidak dikirim; pakai POST /agents/{id}/contact.
    price_guide_per_day dan price_transport (per hari) hanya untuk aplikasi versi lama, sama dengan tarif per jam x 8."""
    return {k: a.get(k) for k in PUBLIC_AGENT_KEYS}


def _rate(a, services_=None) -> int:
    """Tarif per jam untuk layanan yang dipilih (default semua layanan agen)."""
    return sum((a["price_guide_per_hour"] if s_ == "pemandu" else a["price_transport_per_hour"]) or 0
               for s_ in (services_ or a["services"]))


def _agent_price(a, service=None):
    """Harga untuk urutan daftar: tarif per jam layanan yang difilter, atau yang termurah dari layanan agen."""
    prices = [a["price_guide_per_hour"] if s == "pemandu" else a["price_transport_per_hour"]
              for s in ([service] if service else a["services"])]
    prices = [p for p in prices if p is not None]
    return min(prices) if prices else 10**12


@r.get("/agents", tags=["agen"], summary="Daftar agen pemandu & transportasi mitra")
def list_agents(service: Optional[SERVICES] = Query(None, description="Filter: pemandu atau transportasi")):
    """Urut dari harga termurah (harga layanan yang difilter). Nomor WhatsApp tidak ikut dikirim."""
    with db.conn() as c:
        rows = [db.agent_dict(a) for a in c.execute("SELECT * FROM agents").fetchall()]
    rows = [a for a in rows if not service or service in a["services"]]
    rows.sort(key=lambda a: (_agent_price(a, service), a["name"]))
    return {"data": [_agent_public(a) for a in rows], "page": 1, "total": len(rows)}


@r.get("/agents/{agent_id}", tags=["agen"], summary="Detail agen")
def get_agent(agent_id: str):
    with db.conn() as c:
        return _agent_public(_get_agent(c, agent_id))


@r.post("/agents/{agent_id}/contact", tags=["agen"], summary="Link WhatsApp untuk menghubungi agen")
def contact_agent(agent_id: str, b: ContactIn = ContactIn(), user=Depends(security.optional_user)):
    """Mengembalikan link wa.me dengan pesan yang sudah terisi (tanggal, lama, dan tempat dari itinerary kalau ada).
    Setiap panggilan dicatat sebagai lead untuk mitra."""
    with db.conn() as c:
        a = _get_agent(c, agent_id)
        lines = ["Halo " + a["name"] + ", saya menemukan Anda di aplikasi Bolang."]
        if b.itinerary_id:
            if not user:
                raise AppError(401, "UNAUTHORIZED", "Login dulu untuk memakai itinerary_id.")
            row = _load_owned(c, b.itinerary_id, user)
            prm, catalog = json.loads(row["params"]), db.all_places(c)
            names = [catalog[i]["name"] for i in json.loads(row["order_ids"]) if i in catalog]
            lines.append(f"Rencana: {prm['days']} hari mulai {prm['start_date']}.")
            if names:
                lines.append("Tempat: " + ", ".join(names) + ".")
        if b.people:
            lines.append(f"Jumlah: {b.people} orang.")
        need = " dan ".join({"pemandu": "pemandu", "transportasi": "transportasi"}[s_] for s_ in a["services"])
        lines.append(f"Saya ingin tanya ketersediaan {need}. Terima kasih.")
        _lead(c, agent_id, "contact", user["id"] if user else None, b.itinerary_id)
    msg = "\n".join(lines)
    return {"agent_id": agent_id, "message": msg,
            "whatsapp_url": f"https://wa.me/{a['whatsapp']}?text={urllib.parse.quote(msg)}"}


def _insert_agent(c, aid, d, ts, user_id=None):
    c.execute(f"INSERT INTO agents(id,{','.join(AGENT_WRITE_COLS)},user_id,created_at,updated_at) "
              f"VALUES(?,{','.join('?' * len(AGENT_WRITE_COLS))},?,?,?)", [aid, *_agent_row_values(d), user_id, ts, ts])


@r.get("/admin/agents", tags=["admin"], summary="Semua agen lengkap dengan nomor WhatsApp + jumlah lead (JWT admin)")
def admin_list_agents(_=Depends(security.admin_user)):
    with db.conn() as c:
        rows = [db.agent_dict(a) for a in c.execute("SELECT * FROM agents ORDER BY name").fetchall()]
        leads = {(x["agent_id"], x["kind"]): x["n"] for x in c.execute(
            "SELECT agent_id, kind, COUNT(*) n FROM agent_leads GROUP BY agent_id, kind").fetchall()}
    for a in rows:
        a["leads"] = {"contact": leads.get((a["id"], "contact"), 0), "select": leads.get((a["id"], "select"), 0)}
    return {"data": rows, "page": 1, "total": len(rows)}


@r.patch("/admin/agents/{agent_id}", tags=["admin"], summary="Ubah agen (JWT admin)")
def patch_agent(agent_id: str, b: AgentPatch, _=Depends(security.admin_user)):
    """Kirim field yang diubah saja. Mengganti `services` ke satu layanan otomatis mengosongkan field layanan
    lainnya; menambah layanan berarti field layanan itu juga harus dikirim (kalau belum ada)."""
    fields = b.model_dump(exclude_unset=True)
    if not fields:
        raise AppError(422, "VALIDATION_ERROR", "Tidak ada field yang diubah.")
    with db.conn() as c:
        row = c.execute("SELECT * FROM agents WHERE id=?", (agent_id,)).fetchone()
        if not row:
            raise AppError(404, "NOT_FOUND", "Agen tidak ditemukan.")
        cur = db.agent_dict(row)
        for legacy, hourly in (("price_guide_per_day", "price_guide_per_hour"), ("price_transport", "price_transport_per_hour")):
            if legacy in fields and hourly not in fields:  # aplikasi lama mengirim harga per hari
                fields[hourly] = None
        d = _clean_agent({**{k: cur.get(k) for k in AGENT_COLS}, **fields})
        c.execute(f"UPDATE agents SET {','.join(k + '=?' for k in AGENT_WRITE_COLS)},updated_at=? WHERE id=?",
                  [*_agent_row_values(d), db.now(), agent_id])
        return db.agent_dict(c.execute("SELECT * FROM agents WHERE id=?", (agent_id,)).fetchone())


@r.delete("/admin/agents/{agent_id}", status_code=204, tags=["admin"], summary="Hapus agen (JWT admin)")
def delete_agent(agent_id: str, _=Depends(security.admin_user)):
    """Untuk moderasi. Ditolak jika agen masih punya pesanan menunggu atau diterima. Itinerary yang memilih agen ini
    kembali tanpa agen, catatan lead tetap disimpan, dan akun pemiliknya bisa mengajukan diri lagi."""
    with db.conn() as c:
        if not c.execute("SELECT 1 FROM agents WHERE id=?", (agent_id,)).fetchone():
            raise AppError(404, "NOT_FOUND", "Agen tidak ditemukan.")
        if c.execute("SELECT 1 FROM bookings WHERE agent_id=? AND status IN ('menunggu','diterima')",
                     (agent_id,)).fetchone():
            raise AppError(409, "AGENT_HAS_ACTIVE_BOOKINGS",
                           "Agen masih punya pesanan menunggu atau diterima. Selesaikan atau tolak dulu.")
        c.execute("DELETE FROM agents WHERE id=?", (agent_id,))
        c.execute("UPDATE itineraries SET agent_id=NULL WHERE agent_id=?", (agent_id,))
    return Response(status_code=204)


# ================= pesanan jasa agen =================
BOOKING_OPEN = ("menunggu", "diterima")
REJECT_REASONS = ("Jadwal di tanggal itu sudah penuh", "Pemandu atau armada tidak tersedia",
                  "Rute di luar jangkauan layanan", "Alasan lain")


def _to_hours(start: str, end: str) -> float:
    m = planner.to_min(end) - planner.to_min(start)
    return max(0.0, math.ceil(m / 30) / 2)  # dibulatkan ke atas per setengah jam


def _estimate(plan: dict, params: dict, a: dict, services_=None) -> dict:
    """Perkiraan biaya: jam setiap hari (jam mulai hari sampai selesai di tempat terakhir, minimal min_hours agen)
    x tarif per jam layanan yang dipilih. Hari tanpa kunjungan tidak dihitung. Harga final disepakati dengan agen."""
    rate, days = _rate(a, services_), []
    for d in plan["day_plans"]:
        if not d["stops"]:
            continue
        end = d["stops"][-1]["departure_time"]
        hours = _to_hours(params["day_start"], end)
        days.append({"date": d["date"], "start": params["day_start"], "end": end, "hours": hours,
                     "billed_hours": max(hours, a["min_hours"])})
    total_hours = sum(x["billed_hours"] for x in days)
    return {"rate_per_hour": rate, "min_hours": a["min_hours"], "days": days, "total_hours": total_hours,
            "total": int(round(total_hours * rate)), "note": "Perkiraan. Harga final disepakati langsung dengan agen."}


@r.get("/itineraries/{iid}/agents", tags=["pesanan agen"],
       summary="Semua agen beserta perkiraan biaya untuk itinerary ini (JWT pemilik)")
def agents_for_itinerary(iid: str, service: Optional[SERVICES] = Query(None), user=Depends(security.current_user)):
    """Agen melayani semua rencana. Urut dari perkiraan total termurah. Agen sendiri yang menolak pesanan di luar
    jangkauan layanannya."""
    with db.conn() as c:
        row = _load_owned(c, iid, user)
        plan, params = json.loads(row["plan"]), json.loads(row["params"])
        agents = [db.agent_dict(a) for a in c.execute("SELECT * FROM agents").fetchall()]
    agents = [a for a in agents if (not service or service in a["services"]) and _rate(a, [service] if service else None)]
    out = [{**_agent_public(a), "estimate": _estimate(plan, params, a, [service] if service else None)} for a in agents]
    out.sort(key=lambda x: (x["estimate"]["total"], x["name"]))
    return {"data": out, "page": 1, "total": len(out)}


class BookingIn(BaseModel):
    itinerary_id: str
    agent_id: str
    services: Optional[List[SERVICES]] = Field(default=None, min_length=1, description="Kosong = semua layanan agen")
    people: int = Field(ge=1, le=60, examples=[4])
    pickup_point: str = Field(min_length=3, max_length=120, examples=["Stasiun Bandung, pintu selatan"])
    pickup_time: str = Field(pattern=HOURS, examples=["07:30"])
    whatsapp: str = Field(pattern=WA, description="Nomor wisatawan. Baru terlihat oleh agen setelah pesanan diterima",
                          examples=["0812-3456-7890"])
    note: Optional[str] = Field(default=None, max_length=300, examples=["Ada 1 orang tua, mohon jalan santai."])


class BookingPatch(BaseModel):
    status: Literal["dibatalkan"] = Field(description="Wisatawan hanya bisa membatalkan pesanan yang belum selesai")


class AgentAction(BaseModel):
    action: Literal["terima", "tolak", "selesai"]
    reason: Optional[str] = Field(default=None, min_length=3, max_length=200,
                                  description="Wajib untuk tolak, misalnya: " + "; ".join(REJECT_REASONS))


def _booking_out(b, c, *, for_agent=False):
    d = dict(b)
    d["services"], d["estimate"] = json.loads(d["services"]), json.loads(d["estimate"])
    a = c.execute("SELECT * FROM agents WHERE id=?", (d["agent_id"],)).fetchone()
    shared = d["status"] in ("diterima", "selesai")
    if for_agent:
        it = c.execute("SELECT params,plan FROM itineraries WHERE id=?", (d["itinerary_id"],)).fetchone()
        u = c.execute("SELECT name FROM users WHERE id=?", (d["user_id"],)).fetchone()
        d["traveler_name"] = u["name"] if u else None
        if it:
            prm, plan = json.loads(it["params"]), json.loads(it["plan"])
            d["itinerary"] = {"start_date": prm["start_date"], "days": prm["days"], "travel_mode": prm["travel_mode"],
                              "day_plans": [{"date": x["date"], "places": [
                                  {"name": s_["place_snapshot"]["name"], "start_time": s_["start_time"],
                                   "departure_time": s_["departure_time"]} for s_ in x["stops"]]}
                                  for x in plan["day_plans"]]}
        if not shared:
            d["whatsapp"] = None  # nomor wisatawan disembunyikan sampai pesanan diterima
        d.pop("user_id")
    else:
        d["agent"] = None if not a else {**_agent_public(db.agent_dict(a)),
                                         "whatsapp": a["whatsapp"] if shared else None}
    return d


def _get_booking(c, bid):
    b = c.execute("SELECT * FROM bookings WHERE id=?", (bid,)).fetchone()
    if not b:
        raise AppError(404, "NOT_FOUND", "Pesanan tidak ditemukan.")
    return b


@r.post("/bookings", status_code=201, tags=["pesanan agen"], summary="Pesan jasa agen untuk itinerary (JWT pemilik)")
def create_booking(b: BookingIn, user=Depends(security.current_user)):
    """Status awal menunggu. Satu itinerary hanya boleh punya satu pesanan yang masih menunggu atau diterima."""
    with db.conn() as c:
        row = _load_owned(c, b.itinerary_id, user)
        a = _get_agent(c, b.agent_id)
        if a.get("user_id") == user["id"]:
            raise AppError(400, "OWN_AGENT", "Tidak bisa memesan agen milik sendiri.")
        svc = sorted(set(b.services or a["services"]))
        if any(x not in a["services"] for x in svc):
            raise AppError(422, "VALIDATION_ERROR", "Agen ini tidak menyediakan layanan " + ", ".join(svc) + ".")
        if "transportasi" in svc and a["capacity"] and b.people > a["capacity"]:
            raise AppError(422, "OVER_CAPACITY", f"Kapasitas kendaraan agen ini {a['capacity']} orang.")
        if c.execute("SELECT 1 FROM bookings WHERE itinerary_id=? AND status IN ('menunggu','diterima')",
                     (b.itinerary_id,)).fetchone():
            raise AppError(400, "BOOKING_EXISTS", "Itinerary ini sudah punya pesanan agen yang aktif. Batalkan dulu.")
        plan, params = json.loads(row["plan"]), json.loads(row["params"])
        est = _estimate(plan, params, a, svc)
        if not est["days"]:
            raise AppError(400, "EMPTY_ITINERARY", "Itinerary belum punya kunjungan terjadwal.")
        bid, ts = "bk_" + uuid.uuid4().hex[:10], db.now()
        c.execute("INSERT INTO bookings(id,itinerary_id,user_id,agent_id,services,people,pickup_point,pickup_time,"
                  "whatsapp,note,status,estimate,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  (bid, b.itinerary_id, user["id"], a["id"], json.dumps(svc), b.people, b.pickup_point,
                   b.pickup_time, _normalize_wa(b.whatsapp), b.note, "menunggu", json.dumps(est), ts, ts))
        c.execute("UPDATE itineraries SET agent_id=? WHERE id=?", (a["id"], b.itinerary_id))
        _lead(c, a["id"], "booking", user["id"], b.itinerary_id)
        return _booking_out(_get_booking(c, bid), c)


@r.get("/bookings", tags=["pesanan agen"], summary="Pesanan agen milik sendiri (JWT)")
def my_bookings(itinerary_id: Optional[str] = None, user=Depends(security.current_user)):
    with db.conn() as c:
        q, args = "SELECT * FROM bookings WHERE user_id=?", [user["id"]]
        if itinerary_id:
            q, args = q + " AND itinerary_id=?", args + [itinerary_id]
        rows = c.execute(q + " ORDER BY created_at DESC", args).fetchall()
        return {"data": [_booking_out(x, c) for x in rows], "page": 1, "total": len(rows)}


@r.patch("/bookings/{bid}", tags=["pesanan agen"], summary="Batalkan pesanan (JWT pemesan)")
def cancel_booking(bid: str, b: BookingPatch, user=Depends(security.current_user)):
    with db.conn() as c:
        bk = _get_booking(c, bid)
        if bk["user_id"] != user["id"]:
            raise AppError(403, "FORBIDDEN", "Pesanan ini milik pengguna lain.")
        if bk["status"] not in BOOKING_OPEN:
            raise AppError(400, "INVALID_STATUS", f"Pesanan berstatus {bk['status']} tidak bisa dibatalkan.")
        c.execute("UPDATE bookings SET status=?,updated_at=? WHERE id=?", (b.status, db.now(), bid))
        return _booking_out(_get_booking(c, bid), c)


def _my_agent(c, user):
    a = c.execute("SELECT * FROM agents WHERE user_id=?", (user["id"],)).fetchone()
    if not a:
        raise AppError(403, "NOT_AGENT", "Akun ini belum terdaftar sebagai agen. Ajukan lewat POST /agent-applications.")
    return db.agent_dict(a)


@r.get("/agent/bookings", tags=["pesanan agen"], summary="Pesanan masuk untuk agen milik akun ini (JWT agen)")
def agent_bookings(status: Optional[Literal["menunggu", "diterima", "riwayat"]] = Query(
        None, description="riwayat = selesai, ditolak, dan dibatalkan"), user=Depends(security.current_user)):
    with db.conn() as c:
        a = _my_agent(c, user)
        rows = c.execute("SELECT * FROM bookings WHERE agent_id=? ORDER BY created_at DESC", (a["id"],)).fetchall()
        if status == "riwayat":
            rows = [x for x in rows if x["status"] not in BOOKING_OPEN]
        elif status:
            rows = [x for x in rows if x["status"] == status]
        counts = Counter(x["status"] for x in c.execute("SELECT status FROM bookings WHERE agent_id=?", (a["id"],)))
        return {"data": [_booking_out(x, c, for_agent=True) for x in rows], "page": 1, "total": len(rows),
                "counts": dict(counts)}


@r.patch("/agent/bookings/{bid}", tags=["pesanan agen"], summary="Terima, tolak, atau tandai selesai (JWT agen)")
def agent_act(bid: str, b: AgentAction, user=Depends(security.current_user)):
    """menunggu -> diterima atau ditolak (wajib alasan); diterima -> selesai. Setelah diterima, nomor WhatsApp
    wisatawan ikut dikirim ke agen dan nomor agen ke wisatawan."""
    with db.conn() as c:
        a, bk = _my_agent(c, user), _get_booking(c, bid)
        if bk["agent_id"] != a["id"]:
            raise AppError(403, "FORBIDDEN", "Pesanan ini untuk agen lain.")
        allowed = {"terima": "menunggu", "tolak": "menunggu", "selesai": "diterima"}[b.action]
        if bk["status"] != allowed:
            raise AppError(400, "INVALID_STATUS", f"Aksi {b.action} hanya untuk pesanan berstatus {allowed}.")
        if b.action == "tolak" and not b.reason:
            raise AppError(422, "VALIDATION_ERROR", "Alasan wajib diisi saat menolak pesanan.")
        new = {"terima": "diterima", "tolak": "ditolak", "selesai": "selesai"}[b.action]
        c.execute("UPDATE bookings SET status=?,reject_reason=?,updated_at=? WHERE id=?",
                  (new, b.reason if b.action == "tolak" else None, db.now(), bid))
        return _booking_out(_get_booking(c, bid), c, for_agent=True)


class PaymentIn(BaseModel):
    """Pembayaran terjadi di luar aplikasi. Agen mencatat hasilnya di sini supaya wisatawan juga melihatnya."""
    payment_status: Literal["belum", "dp", "lunas"] = Field(description="belum = belum dibayar, dp = uang muka, lunas")
    final_price: Optional[int] = Field(default=None, ge=0, le=100_000_000,
                                       description="Harga yang disepakati. Kosong = harga sebelumnya atau perkiraan")
    paid_amount: Optional[int] = Field(default=None, ge=0, le=100_000_000,
                                       description="Wajib untuk dp. Untuk lunas otomatis sama dengan final_price")
    note: Optional[str] = Field(default=None, max_length=200, examples=["DP lewat transfer, 10 Des"])


@r.patch("/agent/bookings/{bid}/payment", tags=["pesanan agen"], summary="Catat harga disepakati dan status bayar (JWT agen)")
def agent_payment(bid: str, b: PaymentIn, user=Depends(security.current_user)):
    """Hanya untuk pesanan berstatus diterima atau selesai. Status pembayaran terpisah dari status pesanan, jadi
    agen bisa mencatat DP sebelum berangkat dan pelunasan setelah perjalanan."""
    with db.conn() as c:
        a, bk = _my_agent(c, user), _get_booking(c, bid)
        if bk["agent_id"] != a["id"]:
            raise AppError(403, "FORBIDDEN", "Pesanan ini untuk agen lain.")
        if bk["status"] not in ("diterima", "selesai"):
            raise AppError(400, "INVALID_STATUS", "Pembayaran hanya dicatat untuk pesanan yang sudah diterima.")
        price = b.final_price if b.final_price is not None else (bk["final_price"] or json.loads(bk["estimate"])["total"])
        if b.payment_status == "belum":
            paid = 0
        elif b.payment_status == "lunas":
            paid = price
        else:
            if not b.paid_amount or b.paid_amount >= price:
                raise AppError(422, "VALIDATION_ERROR", "Untuk DP, isi paid_amount lebih dari 0 dan kurang dari harga.")
            paid = b.paid_amount
        c.execute("UPDATE bookings SET final_price=?,payment_status=?,paid_amount=?,payment_note=?,updated_at=? WHERE id=?",
                  (price, b.payment_status, paid, b.note, db.now(), bid))
        return _booking_out(_get_booking(c, bid), c, for_agent=True)


# ================= pengajuan menjadi agen =================
class ApplicationAction(BaseModel):
    action: Literal["setujui", "tolak"]
    reason: Optional[str] = Field(default=None, min_length=3, max_length=200, description="Wajib untuk tolak")


def _application_out(x):
    d = dict(x)
    d["data"] = json.loads(d["data"])
    return d


@r.post("/agent-applications", status_code=201, tags=["pengajuan agen"],
        summary="Ajukan diri menjadi agen dengan akun yang sama (JWT)")
def apply_agent(b: AgentIn, user=Depends(security.current_user)):
    """Isian sama dengan data agen. Status awal ditinjau. Setelah admin menyetujui, akun ini mendapat agent_id di
    GET /auth/me dan bisa memakai endpoint /agent/bookings. Email dan kata sandi tidak berubah."""
    d = _clean_agent(b.model_dump())
    with db.conn() as c:
        if c.execute("SELECT 1 FROM agents WHERE user_id=?", (user["id"],)).fetchone():
            raise AppError(400, "ALREADY_AGENT", "Akun ini sudah terdaftar sebagai agen.")
        if c.execute("SELECT 1 FROM agent_applications WHERE user_id=? AND status='ditinjau'", (user["id"],)).fetchone():
            raise AppError(400, "APPLICATION_PENDING", "Masih ada pengajuan yang sedang ditinjau.")
        aid = "ap_" + uuid.uuid4().hex[:10]
        c.execute("INSERT INTO agent_applications(id,user_id,status,data,created_at) VALUES(?,?,?,?,?)",
                  (aid, user["id"], "ditinjau", json.dumps(d), db.now()))
        return _application_out(c.execute("SELECT * FROM agent_applications WHERE id=?", (aid,)).fetchone())


@r.get("/agent-applications/me", tags=["pengajuan agen"], summary="Pengajuan agen terbaru milik akun ini (JWT)")
def my_application(user=Depends(security.current_user)):
    with db.conn() as c:
        x = c.execute("SELECT * FROM agent_applications WHERE user_id=? ORDER BY created_at DESC LIMIT 1",
                      (user["id"],)).fetchone()
    if not x:
        raise AppError(404, "NOT_FOUND", "Belum ada pengajuan agen.")
    return _application_out(x)


@r.get("/admin/agent-applications", tags=["admin"], summary="Daftar pengajuan agen (JWT admin)")
def list_applications(status: Optional[Literal["ditinjau", "disetujui", "ditolak"]] = None,
                      _=Depends(security.admin_user)):
    with db.conn() as c:
        rows = c.execute("SELECT a.*, u.email, u.name AS user_name FROM agent_applications a JOIN users u "
                         "ON u.id=a.user_id ORDER BY a.created_at DESC").fetchall()
    rows = [_application_out(x) for x in rows if not status or x["status"] == status]
    return {"data": rows, "page": 1, "total": len(rows)}


@r.patch("/admin/agent-applications/{app_id}", tags=["admin"], summary="Setujui atau tolak pengajuan agen (JWT admin)")
def review_application(app_id: str, b: ApplicationAction, _=Depends(security.admin_user)):
    """Setujui: data agen dibuat dan ditautkan ke akun pemohon. Tolak: alasan wajib dan tampil ke pemohon."""
    with db.conn() as c:
        x = c.execute("SELECT * FROM agent_applications WHERE id=?", (app_id,)).fetchone()
        if not x:
            raise AppError(404, "NOT_FOUND", "Pengajuan tidak ditemukan.")
        if x["status"] != "ditinjau":
            raise AppError(400, "INVALID_STATUS", f"Pengajuan sudah {x['status']}.")
        ts, agent_id = db.now(), None
        if b.action == "tolak":
            if not b.reason:
                raise AppError(422, "VALIDATION_ERROR", "Alasan wajib diisi saat menolak pengajuan.")
        else:
            if c.execute("SELECT 1 FROM agents WHERE user_id=?", (x["user_id"],)).fetchone():
                raise AppError(400, "ALREADY_AGENT", "Akun pemohon sudah terdaftar sebagai agen.")
            agent_id = "agt_" + uuid.uuid4().hex[:8]
            _insert_agent(c, agent_id, json.loads(x["data"]), ts, user_id=x["user_id"])
        c.execute("UPDATE agent_applications SET status=?,reject_reason=?,agent_id=?,reviewed_at=? WHERE id=?",
                  ("disetujui" if b.action == "setujui" else "ditolak", b.reason if b.action == "tolak" else None,
                   agent_id, ts, app_id))
        return _application_out(c.execute("SELECT * FROM agent_applications WHERE id=?", (app_id,)).fetchone())


# ================= admin: template mitra =================
class TemplatePatch(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=80)
    description: Optional[str] = Field(default=None, max_length=300)


@r.patch("/admin/templates/{tid}", tags=["admin"], summary="Ubah judul atau deskripsi template (JWT admin)")
def patch_template(tid: str, b: TemplatePatch, _=Depends(security.admin_user)):
    fields = b.model_dump(exclude_unset=True)
    if not fields:
        raise AppError(422, "VALIDATION_ERROR", "Tidak ada field yang diubah.")
    with db.conn() as c:
        if not c.execute("SELECT 1 FROM templates WHERE id=?", (tid,)).fetchone():
            raise AppError(404, "NOT_FOUND", "Template tidak ditemukan.")
        for k, v in fields.items():
            c.execute(f"UPDATE templates SET {k}=? WHERE id=?", (v, tid))
        return _template_out(c.execute("SELECT * FROM templates WHERE id=?", (tid,)).fetchone(), db.all_places(c))


@r.delete("/admin/templates/{tid}", status_code=204, tags=["admin"],
          summary="Hapus template, termasuk yang dibagikan pengguna (JWT admin)")
def delete_template(tid: str, _=Depends(security.admin_user)):
    """Untuk moderasi template yang dibagikan pengguna lewat /itineraries/{id}/share.
    Itinerary asal pengguna tidak ikut terhapus."""
    with db.conn() as c:
        if c.execute("DELETE FROM templates WHERE id=?", (tid,)).rowcount == 0:
            raise AppError(404, "NOT_FOUND", "Template tidak ditemukan.")
    return Response(status_code=204)


# ================= admin: data tren =================
# ================= admin: API key =================
class KeyIn(BaseModel):
    name: str = Field(pattern=r"^[a-z0-9-]{2,40}$", examples=["kisah-kalender-budaya"])


@r.post("/admin/api-keys", status_code=201, tags=["admin"], summary="Buat X-API-Key untuk layanan lain (JWT admin)")
def create_key(b: KeyIn, _=Depends(security.admin_user)):
    key = security.new_api_key()
    with db.conn() as c:
        cur = c.execute("INSERT INTO api_keys(name,prefix,key_hash,created_at) VALUES(?,?,?,?)",
                        (b.name, key[:7], security.hash_key(key), db.now()))
    return {"id": cur.lastrowid, "name": b.name, "api_key": key,
            "note": "Simpan sekarang. Key hanya ditampilkan sekali dan disimpan sebagai hash."}


@r.get("/admin/api-keys", tags=["admin"], summary="Daftar API key (tanpa nilai key)")
def list_keys(_=Depends(security.admin_user)):
    with db.conn() as c:
        rows = c.execute("SELECT id,name,prefix,active,created_at,last_used_at FROM api_keys ORDER BY id").fetchall()
    return {"data": [{**dict(x), "active": bool(x["active"])} for x in rows], "page": 1, "total": len(rows)}


@r.delete("/admin/api-keys/{key_id}", tags=["admin"], summary="Cabut API key")
def revoke_key(key_id: int, _=Depends(security.admin_user)):
    with db.conn() as c:
        if c.execute("UPDATE api_keys SET active=0 WHERE id=?", (key_id,)).rowcount == 0:
            raise AppError(404, "NOT_FOUND", "API key tidak ditemukan.")
    return {"id": key_id, "active": False}


app.include_router(r, prefix="/api")
app.include_router(r, include_in_schema=False)  # path tanpa /api tetap jalan


DOCS_HTML = Path(__file__).parent / "static" / "docs.html"


@app.get("/api/docs", include_in_schema=False, response_class=HTMLResponse)
def docs():
    """Dokumentasi lengkap (halaman statis): cara pakai, API key, cluster, task, kelas pokok, error."""
    return HTMLResponse(DOCS_HTML.read_text(encoding="utf-8"))


@app.get("/api/swagger", include_in_schema=False)
def swagger():
    """Swagger tetap ada untuk mencoba endpoint, tapi bukan halaman dokumentasi utama."""
    return get_swagger_ui_html(openapi_url="/api/openapi.json", title="Bolang API · Swagger")


@app.get("/api", include_in_schema=False)
@app.get("/docs", include_in_schema=False)
def docs_redirect():
    return RedirectResponse("/api/docs")
