"""Klien ke Bolang API (core di STB).

Layanan integrasi tidak punya database sendiri. Katalog Tempat diambil dari core lalu disimpan 10 menit, dan
tempat makan dari Bandung Xplore diteruskan ke core supaya tersimpan di itinerary pengguna.
"""
import logging
import time

import httpx

from . import config
from .errors import AppError

log = logging.getLogger("bolang.integration.core")
TTL, TIMEOUT = 600, 10
_places: dict = {"until": 0, "data": {}}
UA = f"BolangIntegrasi/{config.VERSION}"


def _headers(extra=None):
    h = {"Accept": "application/json", "User-Agent": UA}
    if config.CORE_API_KEY:
        h["X-API-Key"] = config.CORE_API_KEY
    return h | (extra or {})


def reset():
    _places.update(until=0, data={})


def places() -> dict:
    """Semua tempat di Katalog Tempat: {id: {id, lat, lon, region_code}}. Kalau core tidak bisa dihubungi,
    dipakai data terakhir yang ada (atau kosong): fitur "dekat tempat ini" saja yang hilang, bukan seluruh respons."""
    if _places["until"] > time.time():
        return _places["data"]
    out = {}
    try:
        for page in range(1, 21):  # maksimal 2.000 tempat
            r = httpx.get(config.CORE_API_URL.rstrip("/") + "/places", params={"page": page, "limit": 100},
                          headers=_headers(), timeout=TIMEOUT)
            r.raise_for_status()
            j = r.json()
            for p in j.get("data", []):
                out[p["id"]] = {k: p.get(k) for k in ("id", "name", "lat", "lon", "region_code")}
            if len(j.get("data", [])) < 100 or len(out) >= j.get("total", 0):
                break
    except Exception as e:  # noqa: BLE001
        log.warning("Katalog Tempat dari core gagal diambil: %s", e)
        _places["until"] = time.time() + 60  # coba lagi semenit kemudian
        return _places["data"]
    _places.update(until=time.time() + TTL, data=out)
    return out


def add_meal(iid: str, authorization: str, body: dict):
    """Teruskan tempat makan ke POST /itineraries/{iid}/meals di core, dengan token pengguna yang sama.
    Mengembalikan (status, json) dari core apa adanya."""
    try:
        r = httpx.post(config.CORE_API_URL.rstrip("/") + f"/itineraries/{iid}/meals", json=body,
                       headers=_headers({"Authorization": authorization}), timeout=30)
        return r.status_code, r.json()
    except Exception as e:  # noqa: BLE001
        log.warning("Meneruskan tempat makan ke core gagal: %s", e)
        raise AppError(503, "CORE_UNAVAILABLE", "Bolang API sedang tidak bisa dihubungi.")
