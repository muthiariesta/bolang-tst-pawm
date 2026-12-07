"""Adapter (ACL) ke layanan kelompok lain.

- Kisah & Kalender Budaya: kisah per wilayah dan acara budaya per tanggal.
- Bandung Xplore (Bebas): tempat makan di sekitar sebuah titik.

Bentuk data mereka diterjemahkan di sini ke bentuk yang dipakai aplikasi Bolang, jadi kalau API mereka
berubah cukup file ini yang disesuaikan. Hasil disimpan 10 menit; setelah gagal, adapter berhenti mencoba
selama 60 detik dan endpoint menjawab 503 supaya aplikasi cukup menyembunyikan bagian itu.
"""
import datetime
import logging
import math
import time

import httpx

from . import config, db
from .errors import AppError

log = logging.getLogger("bolang.integrations")
TTL, COOLDOWN, TIMEOUT = 600, 60, 8
_cache: dict = {}
_down_until: dict = {}
UA = "BolangAPI/1.1 (https://bertigasamatitut.stei.fun/api/docs)"


def _get(service: str, base: str, key: str, path: str, params: dict):
    """GET ke layanan lain dengan cache, cooldown, dan pesan error yang seragam."""
    if not base:
        raise AppError(503, "UPSTREAM_ERROR", f"Layanan {service} belum diatur.")
    ck = (base, path, tuple(sorted((k, str(v)) for k, v in params.items() if v is not None)))
    hit = _cache.get(ck)
    if hit and hit[0] > time.time():
        return hit[1]
    if _down_until.get(service, 0) > time.time():
        raise AppError(503, "UPSTREAM_ERROR", f"Layanan {service} sedang tidak bisa dihubungi.")
    headers = {"Accept": "application/json", "User-Agent": UA}
    if key:
        headers["X-API-Key"] = key
    try:
        r = httpx.get(base.rstrip("/") + path, params={k: v for k, v in params.items() if v is not None},
                      headers=headers, timeout=TIMEOUT, follow_redirects=True)
        r.raise_for_status()
        data = r.json()
    except Exception as e:  # noqa: BLE001
        log.warning("%s %s gagal: %s", service, path, e)
        _down_until[service] = time.time() + COOLDOWN
        raise AppError(503, "UPSTREAM_ERROR", f"Layanan {service} sedang tidak bisa dihubungi.")
    _cache[ck] = (time.time() + TTL, data)
    return data


def _items(data):
    if isinstance(data, list):
        return data
    for k in ("items", "data", "results"):
        if isinstance(data, dict) and isinstance(data.get(k), list):
            return data[k]
    return []


def _km(a_lat, a_lon, b_lat, b_lon):
    p = math.pi / 180
    h = (math.sin((b_lat - a_lat) * p / 2) ** 2
         + math.cos(a_lat * p) * math.cos(b_lat * p) * math.sin((b_lon - a_lon) * p / 2) ** 2)
    return 12742 * math.asin(math.sqrt(h))


def _latlon(x):
    loc = x.get("location") if isinstance(x.get("location"), dict) else x
    try:
        return float(loc["lat"]), float(loc["lon"])
    except (KeyError, TypeError, ValueError):
        return None, None


def _nearest_place(lat, lon, max_km=1.0):
    """ID tempat Bolang terdekat dari sebuah titik (maks 1 km), supaya acara bisa ditampilkan di Detail Tempat."""
    if lat is None:
        return None
    with db.conn() as c:
        rows = c.execute("SELECT id, lat, lon FROM places").fetchall()
    best = min(((_km(lat, lon, r[1], r[2]), r[0]) for r in rows), default=None)
    return best[1] if best and best[0] <= max_km else None


def _starts_with_any(code, prefixes):
    return not prefixes or any(str(code or "").startswith(p) for p in prefixes)


# ---------------------------------------------------------------- Kisah & Kalender Budaya
def stories(region_codes):
    data = _get("Kisah & Kalender Budaya", config.KISAH_API_URL, config.KISAH_API_KEY, "/stories",
                {"sort": "popular", "limit": 50})
    out = []
    for s in _items(data):
        if not _starts_with_any(s.get("region_code"), region_codes):
            continue
        lat, lon = _latlon(s)
        out.append({"id": s.get("id"), "region_code": s.get("region_code"), "title": s.get("title") or s.get("name"),
                    "summary": s.get("summary") or "", "type": s.get("type"), "lat": lat, "lon": lon,
                    "source": "kisah-kalender-budaya"})
    return out


def events(date_from, date_to, region_code=None, place_id=None):
    data = _get("Kisah & Kalender Budaya", config.KISAH_API_URL, config.KISAH_API_KEY, "/events",
                {"from": date_from.isoformat(), "to": date_to.isoformat()})
    seen, out = set(), []
    for e in _items(data):
        if e.get("id") in seen or (e.get("status") not in (None, "published")):
            continue
        seen.add(e.get("id"))
        start = str(e.get("start_date") or e.get("date") or "")[:10]
        end = str(e.get("end_date") or start)[:10]
        if not start or end < date_from.isoformat() or start > date_to.isoformat():
            continue
        lat, lon = _latlon(e)
        near = _nearest_place(lat, lon)
        if region_code and not str(e.get("region_code") or "").startswith(region_code) and near != place_id:
            continue
        out.append({
            "id": e.get("id"),
            "title": e.get("name") or e.get("title"),
            "summary": e.get("description") or e.get("summary") or "",
            # tanggal yang ditampilkan = hari pertama acara yang masuk rentang (acara beberapa hari tetap muncul)
            "date": max(start, date_from.isoformat()),
            "start_date": start, "end_date": end,
            "time": e.get("start_time") or e.get("time"),
            "region_code": e.get("region_code"),
            "place_id": near,
            "location_text": e.get("location_text"),
            "outdoor": e.get("setting") == "outdoor" if e.get("setting") else None,
            "lat": lat, "lon": lon,
            "source_url": e.get("source_url"),
            "source": "kisah-kalender-budaya",
        })
    out.sort(key=lambda x: (x["date"], x["place_id"] != place_id if place_id else False, x["time"] or ""))
    return out


# ---------------------------------------------------------------- Bandung Xplore
FOOD_LABEL = {"makanan_berat": "Makanan berat", "jajanan": "Jajanan", "kafe": "Kafe", "oleh_oleh": "Oleh-oleh",
              "sentra_kuliner": "Sentra kuliner"}


def food(lat, lon, radius_m=3000, limit=5):
    """Pakai /public/eat-now kalau punya API key Xplore; tanpa key memakai /places?category=kuliner (publik)."""
    svc = "Bandung Xplore"
    if config.XPLORE_API_KEY:
        data = _get(svc, config.XPLORE_API_URL, config.XPLORE_API_KEY, "/public/eat-now",
                    {"lat": round(lat, 4), "lon": round(lon, 4), "radius_km": round(radius_m / 1000, 1), "limit": limit})
        out = [{"id": f.get("place_id"), "name": f.get("name"), "cuisine": FOOD_LABEL.get(f.get("food_type"), f.get("food_type")),
                "distance_m": round(float(f.get("distance_km", 0)) * 1000), "open_now": True,
                "halal": f.get("halal"), "price_level": f.get("price_level"), "queue": f.get("queue_status"),
                "closes_at": f.get("closes_at"), "source": "bandung-xplore"} for f in _items(data)]
        return out[:limit]
    data = _get(svc, config.XPLORE_API_URL, "", "/places", {"category": "kuliner"})
    out = []
    for f in _items(data):
        try:
            d = _km(lat, lon, float(f["lat"]), float(f["lon"])) * 1000
        except (KeyError, TypeError, ValueError):
            continue
        if d <= radius_m:
            out.append({"id": f.get("id"), "name": f.get("name"), "cuisine": FOOD_LABEL.get(f.get("food_type"), f.get("food_type")),
                        "distance_m": round(d), "open_now": f.get("is_open_now"), "halal": f.get("halal"),
                        "price_level": f.get("price_level"), "lat": f.get("lat"), "lon": f.get("lon"),
                        "closes_at": f.get("close_time"), "source": "bandung-xplore"})
    out.sort(key=lambda x: x["distance_m"])
    return out[:limit]


def today():
    return datetime.datetime.now(config.WIB).date()
