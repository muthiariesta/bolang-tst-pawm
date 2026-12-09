from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app import config, core_client, integrations, main
from app.main import app

PLACES = {
    "gedung-sate": {"id": "gedung-sate", "name": "Gedung Sate", "lat": -6.902477, "lon": 107.618782, "region_code": "32.73.09"},
    "tahura-djuanda": {"id": "tahura-djuanda", "name": "Tahura", "lat": -6.8564, "lon": 107.631, "region_code": "32.04.06"},
}


class Resp:
    def __init__(self, data, status=200):
        self.data, self.status_code = data, status

    def raise_for_status(self):
        if isinstance(self.data, Exception):
            raise self.data

    def json(self):
        return self.data


@pytest.fixture()
def c():
    with TestClient(app) as cl:
        yield cl


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    integrations._cache.clear()
    integrations._down_until.clear()
    core_client.reset()
    main._hits.clear()
    monkeypatch.setattr(config, "XPLORE_API_KEY", "")
    monkeypatch.setattr(core_client, "places", lambda: PLACES)


def upstream(monkeypatch, routes):
    """Pura-pura jadi API kelompok lain: url yang berakhiran kunci routes menjawab datanya."""
    def fake_get(url, params=None, headers=None, **kw):
        fake_get.calls.append((url, params, headers))
        for suffix, data in routes.items():
            if url.endswith(suffix):
                return Resp(data)
        return Resp(RuntimeError("tidak terhubung"))
    fake_get.calls = []
    monkeypatch.setattr(integrations.httpx, "get", fake_get)
    return fake_get


def test_health_both_prefixes(c):
    assert c.get("/health").json()["service"] == "bolang-integrasi"
    assert c.get("/api/health").json()["status"] == "ok"
    assert c.get("/api/docs").status_code == 200


def test_events(c, monkeypatch):
    t = date.today()
    d = lambda n: (t + timedelta(days=n)).isoformat()  # noqa: E731
    fake = upstream(monkeypatch, {"/events": {"items": [
        {"id": "e1", "name": "Gelar Budaya Gedung Sate", "description": "Degung", "start_date": d(0), "end_date": d(0),
         "region_code": "32.73.09", "location": {"lat": -6.9026, "lon": 107.6189}, "status": "published"},
        {"id": "e2", "name": "Festival Lembang", "start_date": d(-2), "end_date": d(1), "region_code": "32.17.01",
         "location": {"lat": -6.81, "lon": 107.62}},
        {"id": "e3", "name": "Draf", "start_date": d(1), "region_code": "32.73.01", "status": "pending"},
        {"id": "e1", "name": "dobel", "start_date": d(0), "region_code": "32.73.09"},
    ]}})
    j = c.get("/api/context/events").json()
    assert [e["id"] for e in j["data"]] == ["e1", "e2"]  # tanpa draf dan tanpa id ganda
    assert j["data"][0]["place_id"] == "gedung-sate" and j["data"][1]["date"] == d(0)
    assert fake.calls[0][1] == {"from": d(0), "to": d(3)}
    assert [e["id"] for e in c.get("/api/context/events?region_code=32.17").json()["data"]] == ["e2"]
    j = c.get("/api/context/events?region_code=32.04&place_id=gedung-sate").json()["data"]
    assert [e["id"] for e in j] == ["e1"]  # dekat tempat walaupun beda kabupaten
    assert c.get("/api/context/events?from=2026-01-10&to=2026-01-01").status_code == 422


def test_stories_near_place_and_down_service(c, monkeypatch):
    upstream(monkeypatch, {"/stories": {"items": [
        {"id": "pop1", "region_code": "32.04.40", "title": "Situ Patenggang", "location": {"lat": -7.167, "lon": 107.358}},
        {"id": "pop2", "region_code": "32.04.15", "title": "Cileunca"},
        {"id": "gua", "region_code": "32.04.06", "title": "Gua Jepang", "location": {"lat": -6.8562, "lon": 107.6327}},
        {"id": "kaa", "region_code": "32.73.19", "title": "KAA"}]}})
    assert len(c.get("/api/context/stories?region_codes=32.04,32.73").json()["data"]) == 4
    j = c.get("/api/context/stories?region_codes=32.04&place_id=tahura-djuanda").json()["data"]
    assert j[0]["id"] == "gua" and j[0]["distance_km"] < 0.5
    upstream(monkeypatch, {})
    integrations._cache.clear()
    r = c.get("/api/context/stories?region_codes=32.17")
    assert r.status_code == 503 and r.json()["error"] == "UPSTREAM_ERROR"


def test_stories_still_work_when_core_is_down(c, monkeypatch):
    monkeypatch.setattr(core_client, "places", lambda: {})  # core mati: tanpa urutan "dekat tempat"
    upstream(monkeypatch, {"/stories": {"items": [{"id": "s1", "region_code": "32.04.06", "title": "Gua Jepang"}]}})
    assert [s["id"] for s in c.get("/api/context/stories?region_codes=32.04&place_id=tahura-djuanda").json()["data"]] == ["s1"]


def test_food_with_and_without_key(c, monkeypatch):
    fake = upstream(monkeypatch, {"/places": [
        {"id": 1, "name": "Batagor Dekat", "lat": -6.9030, "lon": 107.6195, "food_type": "jajanan", "is_open_now": True},
        {"id": 2, "name": "Kafe Jauh", "lat": -6.80, "lon": 107.60, "food_type": "kafe"}]})
    j = c.get("/api/context/food?lat=-6.9025&lon=107.6188").json()
    assert [f["name"] for f in j["data"]] == ["Batagor Dekat"] and j["data"][0]["cuisine"] == "Jajanan"
    assert "X-API-Key" not in fake.calls[0][2]
    monkeypatch.setattr(config, "XPLORE_API_KEY", "kunci-xplore")
    fake = upstream(monkeypatch, {"/public/eat-now": {"results": [
        {"place_id": 9, "name": "Mie Kocok", "food_type": "makanan_berat", "distance_km": 0.8}]}})
    j = c.get("/api/context/food?lat=-6.9025&lon=107.6188").json()
    assert j["data"][0]["distance_m"] == 800 and fake.calls[0][2]["X-API-Key"] == "kunci-xplore"


def test_meal_is_fetched_from_xplore_then_forwarded_to_core(c, monkeypatch):
    upstream(monkeypatch, {"/places/21": {"id": 21, "name": "Pasar Cihapit", "lat": -6.9055, "lon": 107.6255,
                                          "food_type": "makanan_berat", "open_time": "07:00", "close_time": "16:00",
                                          "closed_days": [6], "avg_visit_minutes": 300}})
    sent = {}

    def fake_post(url, json=None, headers=None, **kw):
        sent.update(url=url, body=json, headers=headers)
        return Resp({"id": "it1", "meals": [{"id": "m_1", "name": json["place"]["name"]}]}, 200)

    monkeypatch.setattr(core_client.httpx, "post", fake_post)
    body = {"xplore_id": 21, "after_place_id": "gedung-sate"}
    assert c.post("/api/itineraries/it1/meals", json=body).status_code == 401  # tanpa JWT
    r = c.post("/api/itineraries/it1/meals", json=body, headers={"Authorization": "Bearer abc"})
    assert r.status_code == 200 and r.json()["meals"][0]["name"] == "Pasar Cihapit"
    assert sent["url"] == config.CORE_API_URL + "/itineraries/it1/meals"
    assert sent["headers"]["Authorization"] == "Bearer abc"  # token pengguna diteruskan
    p = sent["body"]["place"]
    assert p["xplore_id"] == 21 and p["food_type"] == "Makanan berat" and p["default_visit_min"] == 240  # dibatasi 240
    assert p["opening_hours"]["sun"] is None and p["opening_hours"]["mon"] == ["07:00", "16:00"]
    assert sent["body"]["after_place_id"] == "gedung-sate" and sent["body"]["date"] is None

    # galat dari core diteruskan apa adanya
    monkeypatch.setattr(core_client.httpx, "post",
                        lambda *a, **k: Resp({"error": "FORBIDDEN", "message": "Bukan milikmu."}, 403))
    r = c.post("/api/itineraries/it1/meals", json=body, headers={"Authorization": "Bearer abc"})
    assert r.status_code == 403 and r.json()["error"] == "FORBIDDEN"

    def down(*a, **k):
        raise RuntimeError("timeout")
    monkeypatch.setattr(core_client.httpx, "post", down)
    assert c.post("/api/itineraries/it1/meals", json=body, headers={"Authorization": "Bearer abc"}).json()["error"] == "CORE_UNAVAILABLE"
    # tempat makan tidak ada di Xplore
    assert c.post("/api/itineraries/it1/meals", json={"xplore_id": 99},
                  headers={"Authorization": "Bearer abc"}).status_code in (404, 503)


def test_core_places_are_cached_and_paged(monkeypatch):
    monkeypatch.undo()  # pakai core_client.places yang asli
    core_client.reset()
    calls = []

    def fake_get(url, params=None, headers=None, **kw):
        calls.append(params["page"])
        start = (params["page"] - 1) * 100
        data = [{"id": f"p{i}", "lat": 0, "lon": 0, "region_code": "32"} for i in range(start, min(start + 100, 105))]
        return Resp({"data": data, "page": params["page"], "total": 105})
    monkeypatch.setattr(core_client.httpx, "get", fake_get)
    assert len(core_client.places()) == 105 and calls == [1, 2]
    core_client.places()
    assert calls == [1, 2]  # dari cache

    core_client.reset()
    monkeypatch.setattr(core_client.httpx, "get", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("mati")))
    assert core_client.places() == {}


def test_rate_limit(c, monkeypatch):
    monkeypatch.setattr(config, "RATE_LIMIT", 3)
    upstream(monkeypatch, {"/places": []})
    codes = [c.get("/api/context/food?lat=-6.9&lon=107.6").status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]
