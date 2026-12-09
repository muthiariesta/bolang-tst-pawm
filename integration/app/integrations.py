"""Adapter (ACL) ke layanan kelompok lain.

- Kisah & Kalender Budaya: kisah per wilayah dan acara budaya per tanggal.
- Bandung Xplore (Bebas): tempat makan di sekitar sebuah titik.

Bentuk data mereka diterjemahkan di sini ke bentuk yang dipakai aplikasi Bolang, jadi kalau API mereka
berubah cukup file ini yang disesuaikan. Hasil disimpan 10 menit; setelah gagal, adapter berhenti mencoba
selama 60 detik dan endpoint menjawab 503 supaya aplikasi cukup menyembunyikan bagian itu.

Lokasi tempat Bolang (untuk mencocokkan acara/kisah dengan tempat terdekat) diambil dari core lewat core_client.
"""
import logging
import math
import time

import httpx

from . import config, core_client
from .errors import AppError

log = logging.getLogger("bolang.integrations")
TTL, COOLDOWN, TIMEOUT = 600, 60, 8
_cache: dict = {}
_down_until: dict = {}
UA = f"BolangIntegrasi/{config.VERSION} (https://bertigasamatitut.stei.fun/api/docs)"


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
        if getattr(r, "status_code", 200) == 404:  # data memang tidak ada: bukan tanda layanannya mati
            raise AppError(404, "NOT_FOUND", f"Data tidak ditemukan di layanan {service}.")
        r.raise_for_status()
        data = r.json()
    except AppError:
        raise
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


NEAR_KM = 1.5


def _places_near(lat, lon, max_km=NEAR_KM):
    """ID tempat Bolang dalam radius max_km dari sebuah titik, urut dari yang terdekat. Dipakai supaya acara
    tampil di Detail Tempat walaupun kode wilayahnya beda (mis. Tahura tercatat di Kota Bandung oleh mereka)."""
    if lat is None:
        return []
    rows = core_client.places().values()
    return [pid for d, pid in sorted((_km(lat, lon, p["lat"], p["lon"]), p["id"]) for p in rows) if d <= max_km]


def _starts_with_any(code, prefixes):
    return not prefixes or any(str(code or "").startswith(p) for p in prefixes)


# ---------------------------------------------------------------- Kisah & Kalender Budaya
def _place(place_id):
    """(id, lat, lon, region_code) tempat Bolang, atau None kalau tidak ada / core tidak bisa dihubungi."""
    p = core_client.places().get(place_id) if place_id else None
    return (p["id"], p["lat"], p["lon"], p["region_code"]) if p else None


def stories(region_codes, place_id=None):
    """Kisah per wilayah. Dengan place_id, kisah yang lokasinya dekat tempat itu ikut dan ditaruh paling atas,
    lalu kisah sekecamatan, baru kisah lain di kabupaten/kota yang sama (urut popularitas)."""
    data = _get("Kisah & Kalender Budaya", config.KISAH_API_URL, config.KISAH_API_KEY, "/stories",
                {"sort": "popular", "limit": 100})
    place = _place(place_id)
    out = []
    for i, s in enumerate(_items(data)):
        lat, lon = _latlon(s)
        dist = _km(place[1], place[2], lat, lon) if place and lat is not None else None
        near_place = dist is not None and dist <= NEAR_KM
        if not near_place and not _starts_with_any(s.get("region_code"), region_codes):
            continue
        same_kec = bool(place) and s.get("region_code") == place[3]
        rank = (0 if near_place else 1 if same_kec else 2, dist if near_place else i)
        out.append((rank, {"id": s.get("id"), "region_code": s.get("region_code"),
                           "title": s.get("title") or s.get("name"), "summary": s.get("summary") or "",
                           "type": s.get("type"), "lat": lat, "lon": lon,
                           "distance_km": round(dist, 2) if dist is not None else None,
                           "source": "kisah-kalender-budaya"}))
    return [x for _, x in sorted(out, key=lambda t: t[0])]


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
        near = _places_near(lat, lon)
        if region_code and not str(e.get("region_code") or "").startswith(region_code) and place_id not in near:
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
            # tempat yang diminta didahulukan kalau acaranya di dekat tempat itu
            "place_id": place_id if place_id in near else (near[0] if near else None),
            "place_ids": near,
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


DAY_KEYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


def xplore_place(xplore_id: int) -> dict:
    """Data satu tempat makan dari Bandung Xplore, diterjemahkan ke bentuk tempat Bolang (untuk stop kuliner)."""
    key = config.XPLORE_API_KEY
    path = f"/public/places/{xplore_id}" if key else f"/places/{xplore_id}"
    f = _get("Bandung Xplore", config.XPLORE_API_URL, key, path, {})
    if not isinstance(f, dict) or "lat" not in f:
        raise AppError(404, "NOT_FOUND", "Tempat makan tidak ditemukan di Bandung Xplore.")
    op, cl = f.get("open_time") or "00:00", f.get("close_time") or "23:59"
    if cl <= op:  # buka sampai lewat tengah malam: dipotong di akhir hari
        cl = "23:59"
    closed = set(f.get("closed_days") or [])  # 0 = Senin
    return {
        "id": f"xplore:{f.get('id', xplore_id)}", "xplore_id": f.get("id", xplore_id), "name": f.get("name"),
        "lat": float(f["lat"]), "lon": float(f["lon"]), "region_code": None, "category": "kuliner",
        "food_type": FOOD_LABEL.get(f.get("food_type"), f.get("food_type")), "outdoor": False,
        "opening_hours": {d: (None if i in closed else [op, cl]) for i, d in enumerate(DAY_KEYS)},
        "default_visit_min": int(f.get("avg_visit_minutes") or 60), "source": "bandung-xplore",
    }

