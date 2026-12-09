import os
import tempfile

os.environ["DB_PATH"] = os.path.join(tempfile.mkdtemp(), "t.db")
os.environ["ADMIN_EMAIL"], os.environ["ADMIN_PASSWORD"] = "admin@jr.test", "adminpass123"
os.environ["JWT_SECRET"] = "x" * 48

from datetime import timedelta  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import config, main, services  # noqa: E402
from app.main import app  # noqa: E402


def offline(u, p=None):
    raise RuntimeError("offline")


def fake_meteo(prob):
    from datetime import date as D
    def f(u, p=None):
        if "open-meteo" not in u:
            raise RuntimeError("offline")
        a, b = D.fromisoformat(p["start_date"]), D.fromisoformat(p["end_date"])
        days = [(a + timedelta(days=i)).isoformat() for i in range((b - a).days + 1)]
        n = len(days)
        return {"daily": {"time": days, "precipitation_probability_max": [prob] * n, "precipitation_sum": [12.4] * n,
                          "temperature_2m_max": [27.1] * n, "temperature_2m_min": [19.5] * n, "weather_code": [63] * n}}
    return f


@pytest.fixture(scope="module")
def c():
    with TestClient(app) as cl:
        yield cl


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    services.reset()
    main._hits.clear()
    monkeypatch.setattr(services, "_http_get", offline)


def login(c, email, pw):
    return {"Authorization": "Bearer " + c.post("/api/auth/login", json={"email": email, "password": pw}).json()["token"]}


def user(c, email):
    c.post("/api/auth/register", json={"email": email, "password": "rahasia123"})
    return login(c, email, "rahasia123")


def next_weekday(wd):  # 0 = Senin
    d = config.today() + timedelta(days=1)
    while d.weekday() != wd:
        d += timedelta(days=1)
    return d.isoformat()


START = {"lat": -6.9218, "lon": 107.6071}


def test_health_both_prefixes(c):
    assert c.get("/health").json()["status"] == "ok"
    assert c.get("/api/health").status_code == 200


def test_places_filters(c):
    j = c.get("/api/places").json()
    assert j["total"] == 55 and j["page"] == 1
    assert c.get("/api/places?outdoor=false").json()["total"] == 17
    assert c.get("/api/places?region_code=32.73").json()["total"] == 29
    assert c.get("/api/places?limit=100").json()["total"] == 55
    assert c.get("/api/places/museum-geologi").json()["opening_hours"]["fri"] is None
    assert c.get("/api/places/xxx").json()["error"] == "NOT_FOUND"


def test_authn_and_roles(c):
    b = {"email": "a@b.co", "password": "rahasia123"}
    assert c.post("/api/auth/register", json=b).status_code == 201
    assert c.post("/api/auth/register", json=b).json()["error"] == "EMAIL_TAKEN"
    assert c.post("/api/auth/login", json={**b, "password": "salah"}).json()["error"] == "INVALID_CREDENTIALS"
    h = login(c, b["email"], b["password"])
    assert c.get("/api/auth/me", headers=h).json()["role"] == "user"
    assert c.get("/api/auth/me", headers={"Authorization": "Bearer palsu"}).status_code == 401
    p = {"id": "tes-tempat", "name": "Tes", "lat": -6.9, "lon": 107.6, "region_code": "32.73.02",
         "category": "taman", "default_visit_min": 60, "outdoor": True,
         "opening_hours": {d: ["08:00", "17:00"] for d in ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]}}
    assert c.post("/api/places", json=p).status_code == 401
    assert c.post("/api/places", json=p, headers=h).status_code == 403
    adm = login(c, "admin@jr.test", "adminpass123")
    assert c.post("/api/places", json={**p, "region_code": "32.73"}, headers=adm).status_code == 422
    assert c.post("/api/places", json=p, headers=adm).status_code == 201


def test_api_key_lifecycle(c):
    adm = login(c, "admin@jr.test", "adminpass123")
    assert c.post("/api/admin/api-keys", json={"name": "kisah"}, headers=user(c, "u2@b.co")).status_code == 403
    k = c.post("/api/admin/api-keys", json={"name": "kisah"}, headers=adm).json()
    assert k["api_key"].startswith("jr_")
    assert c.get("/api/places", headers={"X-API-Key": k["api_key"]}).status_code == 200
    assert c.get("/api/places", headers={"X-API-Key": "jr_salah"}).json()["error"] == "INVALID_API_KEY"
    listed = c.get("/api/admin/api-keys", headers=adm).json()["data"]
    assert "api_key" not in listed[0] and listed[0]["last_used_at"]
    c.delete(f"/api/admin/api-keys/{k['id']}", headers=adm)
    assert c.get("/api/places", headers={"X-API-Key": k["api_key"]}).status_code == 401


def test_rate_limit(c):
    for _ in range(config.RATE_LIMIT):
        c.get("/api/places/curug-dago")
    assert c.get("/api/places/curug-dago").json()["error"] == "RATE_LIMITED"


def test_itinerary_schedule_ownership_template(c):
    h, other = user(c, "owner@b.co"), user(c, "other@b.co")
    body = {"place_ids": ["trans-studio-bandung", "museum-geologi", "curug-dago"], "start_point": START,
            "start_date": next_weekday(0), "days": 1}
    assert c.post("/api/itineraries", json=body).status_code == 401
    it = c.post("/api/itineraries", json=body, headers=h).json()
    day = it["day_plans"][0]
    names = [s["place_snapshot"]["id"] for s in day["stops"]]
    assert set(names) | {u["place_id"] for u in it["unscheduled"]} == set(body["place_ids"])
    assert all(leg["source"] == "estimate" for leg in day["legs"])
    assert all(len(leg["geometry"]) == 2 for leg in day["legs"])  # fallback: garis lurus
    for s in day["stops"]:  # waktu mulai kunjungan di dalam jam buka
        rng = s["place_snapshot"]["opening_hours"]["mon"]
        assert rng[0] <= s["start_time"] and s["departure_time"] <= rng[1]
    # otorisasi pemilik
    assert c.get(f"/api/itineraries/{it['id']}", headers=other).json()["error"] == "FORBIDDEN"
    assert c.patch(f"/api/itineraries/{it['id']}", json={"status": "selesai"}, headers=other).status_code == 403
    assert c.get("/api/itineraries", headers=other).json()["total"] == 0
    # belum selesai -> tidak bisa dibagikan
    assert c.post(f"/api/itineraries/{it['id']}/share", headers=h).json()["error"] == "NOT_FINISHED"
    assert c.patch(f"/api/itineraries/{it['id']}", json={"status": "selesai"}, headers=h).json()["status"] == "selesai"
    t = c.post(f"/api/itineraries/{it['id']}/share", headers=h).json()
    assert "owner_id" not in t and t["days"] == 1
    assert c.get("/api/templates?place_id=curug-dago").json()["total"] == 1


def test_closed_day_goes_unscheduled(c):
    h = user(c, "fri@b.co")
    it = c.post("/api/itineraries", headers=h, json={"place_ids": ["museum-geologi"], "start_point": START,
                                                      "start_date": next_weekday(4), "days": 1}).json()
    assert it["unscheduled"][0]["reason"] == "CLOSED_ON_DAY"


def test_day_limit_moves_to_next_day(c):
    h = user(c, "limit@b.co")
    it = c.post("/api/itineraries", headers=h, json={
        "place_ids": ["trans-studio-bandung", "tangkuban-parahu", "orchid-forest-cikole", "curug-dago"],
        "start_point": START, "start_date": next_weekday(5), "days": 2, "max_hours": 6}).json()
    per_day = [len(d["stops"]) for d in it["day_plans"]]
    assert per_day[0] >= 1 and per_day[1] >= 1


def test_lock_and_reorder(c):
    h = user(c, "lock@b.co")
    it = c.post("/api/itineraries", headers=h, json={
        "place_ids": ["curug-dago", "museum-geologi", "trans-studio-bandung"],
        "start_point": START, "start_date": next_weekday(0), "days": 1}).json()
    new = list(reversed(it["order"]))
    j = c.patch(f"/api/itineraries/{it['id']}", headers=h, json={"order": new}).json()
    assert j["order"] == new
    j = c.patch(f"/api/itineraries/{it['id']}", headers=h, json={"locked": [new[0]]}).json()
    assert j["order"][0] == new[0] and j["locked"] == [new[0]]
    assert c.patch(f"/api/itineraries/{it['id']}", headers=h, json={"order": ["curug-dago"]}).json()["error"] == "INVALID_ORDER"


def test_rain_risk_with_indoor_alternative(c, monkeypatch):
    monkeypatch.setattr(services, "_http_get", fake_meteo(85))
    h = user(c, "rain@b.co")
    it = c.post("/api/itineraries", headers=h, json={"place_ids": ["curug-dago"], "start_point": START,
                                                      "start_date": next_weekday(1), "days": 1}).json()
    w = it["day_plans"][0]["warnings"][0]
    assert w["code"] == "RAIN_RISK" and w["alternatives"]
    assert all(a["distance_km"] <= 10 for a in w["alternatives"])


def test_weather_and_route_endpoints(c, monkeypatch):
    d = config.today().isoformat()
    assert c.get(f"/api/weather?lat=-6.9&lon=107.6&date={d}").json()["error"] == "UPSTREAM_UNAVAILABLE"
    far = (config.today() + timedelta(days=16)).isoformat()
    r = c.get(f"/api/weather?lat=-6.9&lon=107.6&date={far}")
    assert r.status_code == 422 and r.json()["error"] == "DATE_OUT_OF_RANGE"
    services.reset()
    line = {"type": "LineString", "coordinates": [[107.6071, -6.9218], [107.615, -6.92], [107.63, -6.92]]}
    monkeypatch.setattr(services, "_http_get", lambda u, p=None: {"routes": [{"distance": 8200, "duration": 1260, "geometry": line}]})
    j = c.post("/api/route/estimate", json={"from": START, "to": {"lat": -6.92, "lon": 107.63}}).json()
    assert j == {"distance_m": 8200, "duration_s": 1890, "source": "osrm", "distance_km": 8.2, "duration_min": 32,
                 "mode": "mobil", "geometry": [[107.6071, -6.9218], [107.615, -6.92], [107.63, -6.92]]}  # 1260 x 1,5
    motor = c.post("/api/route/estimate", json={"from": START, "to": {"lat": -6.92, "lon": 107.63}, "mode": "motor"}).json()
    assert motor["duration_s"] == 1512 and motor["source"] == "cache" and motor["distance_m"] == 8200  # 1260 x 1,2
    old = c.post("/api/route/estimate", json={"from": START, "to": {"lat": -6.92, "lon": 107.63}, "mode": "driving"}).json()
    assert old["mode"] == "mobil" and old["duration_s"] == 1890  # nama lama tetap diterima
    assert c.post("/api/route/estimate", json={"from": START, "to": START, "mode": "walking"}).json()["source"] == "estimate"


def test_weather_contract_for_kisah(c, monkeypatch):
    monkeypatch.setattr(services, "_http_get", fake_meteo(80))
    d = (config.today() + timedelta(days=15)).isoformat()
    j = c.get(f"/weather?lat=-6.9211&lon=107.6094&date={d}").json()
    for k in ("date", "precipitation_probability", "fetched_at", "precipitation_mm", "temp_min", "temp_max",
              "weather_code", "source"):
        assert k in j
    assert j["date"] == d and j["precipitation_probability"] == 80 and j["fetched_at"].endswith("+07:00")
    assert c.get(f"/weather?lat=-6.9211&lon=107.6094&date={d}").json()["source"] == "cache"
    a, b = config.today().isoformat(), (config.today() + timedelta(days=2)).isoformat()
    days = c.get(f"/api/weather?lat=-6.9211&lon=107.6094&date={a}&end_date={b}").json()["days"]
    assert [x["date"] for x in days] == [a, (config.today() + timedelta(days=1)).isoformat(), b]
    assert c.get(f"/api/weather?lat=-6.9&lon=107.6&date={b}&end_date={a}").status_code == 422


def test_photo_and_patch_place(c):
    adm = login(c, "admin@jr.test", "adminpass123")
    assert c.get("/api/places/taman-film").json()["photo"] is None  # tempat tanpa foto di seed
    assert c.get("/api/places/curug-dago").json()["photo"]["source"].startswith("https://commons.wikimedia.org/")
    body = {"photo": {"url": "https://example.org/taman-film.jpg", "credit": "Fotografer", "license": "CC BY-SA 4.0"}}
    assert c.patch("/api/places/taman-film", json=body, headers=user(c, "p@b.co")).status_code == 403
    assert c.patch("/api/places/taman-film", json={"photo": {"url": "http://x"}}, headers=adm).status_code == 422
    j = c.patch("/api/places/taman-film", json=body, headers=adm).json()
    assert j["photo"]["url"] == "https://example.org/taman-film.jpg" and j["photo"]["credit"] == "Fotografer"
    assert c.patch("/api/places/xxx", json=body, headers=adm).status_code == 404


def test_migration_adds_photo_column(tmp_path, monkeypatch):
    import sqlite3
    from app import config, db
    path = tmp_path / "old.db"
    s = sqlite3.connect(path)
    s.execute("CREATE TABLE places(id TEXT PRIMARY KEY, name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,"
              " region_code TEXT NOT NULL, category TEXT NOT NULL, opening_hours TEXT, default_visit_min INTEGER NOT NULL,"
              " outdoor INTEGER NOT NULL, verified INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)")
    s.commit(); s.close()
    monkeypatch.setattr(config, "DB_PATH", str(path))
    db.init()
    cols = {r[1] for r in sqlite3.connect(path).execute("PRAGMA table_info(places)")}
    assert "photo" in cols and "description" in cols


def test_seed_valid_and_import_idempotent(c):
    from app import import_places
    r = import_places.run()  # semua tempat seed lolos validasi PlaceIn
    assert r["ditambah"] == 0 and r["dilewati"] == 55 and r["foto_diisi"] == 0
    assert c.get("/api/places/gedung-sate").json()["photo"]["license"]
    assert import_places.run(update=True)["ditimpa"] == 55


def test_place_description(c):
    from app import db, import_places
    adm = login(c, "admin@jr.test", "adminpass123")
    assert "Gua Jepang" in c.get("/api/places/tahura-djuanda").json()["description"]
    assert all(p["description"] for p in c.get("/api/places?limit=100").json()["data"] if p["id"] != "tes-tempat")
    j = c.patch("/api/places/taman-film", headers=adm, json={"description": "Taman di bawah Pasupati."}).json()
    assert j["description"] == "Taman di bawah Pasupati."
    assert c.patch("/api/places/taman-film", headers=adm, json={"description": "x" * 501}).status_code == 422
    with db.conn() as cn:  # database lama: deskripsi kosong ikut diisi oleh import tanpa --update
        cn.execute("UPDATE places SET description=NULL WHERE id='gedung-sate'")
    assert import_places.run()["deskripsi_diisi"] == 1
    assert c.get("/api/places/gedung-sate").json()["description"].startswith("Kantor Gubernur")


def test_place_photo_is_cached(c, monkeypatch):
    from app import services
    calls = []

    def fake(url):
        calls.append(url)
        return "image/jpeg", b"\xff\xd8fakejpeg"

    monkeypatch.setattr(services, "_download_photo", fake)
    r = c.get("/api/places/gedung-sate/photo")
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg" and r.content.startswith(b"\xff\xd8")
    assert c.get("/api/places/gedung-sate/photo").status_code == 200 and len(calls) == 1  # kedua dari disk
    assert c.get("/api/places/taman-lansia/photo").json()["error"] == "NOT_FOUND"  # belum punya foto
    assert c.get("/api/places/xxx/photo").status_code == 404

    def broken(url):
        raise RuntimeError("403")

    monkeypatch.setattr(services, "_download_photo", broken)
    assert c.get("/api/places/curug-dago/photo").json()["error"] == "UPSTREAM_ERROR"


def _fake_upstream(monkeypatch, routes):
    from app import integrations
    integrations._cache.clear()
    integrations._down_until.clear()

    class Resp:
        def __init__(self, data):
            self.data = data

        def raise_for_status(self):
            if isinstance(self.data, Exception):
                raise self.data

        def json(self):
            return self.data

    def fake_get(url, params=None, headers=None, **kw):
        fake_get.calls.append((url, params, headers))
        for suffix, data in routes.items():
            if url.endswith(suffix):
                return Resp(data)
        return Resp(RuntimeError("404"))

    fake_get.calls = []
    monkeypatch.setattr(integrations.httpx, "get", fake_get)
    return fake_get


def test_context_events_from_kisah(c, monkeypatch):
    from datetime import date, timedelta
    t = date.today()
    d = lambda n: (t + timedelta(days=n)).isoformat()  # noqa: E731
    fake = _fake_upstream(monkeypatch, {"/events": {"items": [
        {"id": "e1", "name": "Gelar Budaya Gedung Sate", "description": "Degung", "start_date": d(0), "end_date": d(0),
         "region_code": "32.73.09", "location": {"lat": -6.9026, "lon": 107.6189}, "status": "published"},
        {"id": "e2", "name": "Festival Lembang", "start_date": d(-2), "end_date": d(1), "region_code": "32.17.01",
         "location": {"lat": -6.81, "lon": 107.62}},
        {"id": "e3", "name": "Draf", "start_date": d(1), "region_code": "32.73.01", "status": "pending"},
        {"id": "e1", "name": "dobel", "start_date": d(0), "region_code": "32.73.09"},
    ]}})
    j = c.get("/api/context/events").json()
    assert [e["id"] for e in j["data"]] == ["e1", "e2"]  # tanpa draf dan tanpa id ganda
    assert j["data"][0]["place_id"] == "gedung-sate" and j["data"][0]["title"] == "Gelar Budaya Gedung Sate"
    assert j["data"][1]["date"] == d(0)  # acara yang sudah mulai tetap tampil hari ini
    assert fake.calls[0][1] == {"from": d(0), "to": d(3)}  # bawaan hari ini sampai 3 hari ke depan
    assert [e["id"] for e in c.get("/api/context/events?region_code=32.17").json()["data"]] == ["e2"]
    # acara di dekat tempat tetap muncul walaupun kode wilayahnya beda kabupaten
    j = c.get("/api/context/events?region_code=32.04&place_id=gedung-sate").json()["data"]
    assert [e["id"] for e in j] == ["e1"] and j[0]["place_id"] == "gedung-sate"


def test_context_stories_and_down_service(c, monkeypatch):
    _fake_upstream(monkeypatch, {"/stories": {"total": 2, "items": [
        {"id": "s1", "region_code": "32.17.01", "title": "Sangkuriang", "summary": "Legenda", "type": "legenda"},
        {"id": "s2", "region_code": "32.73.19", "title": "KAA", "summary": "Sejarah"}]}})
    j = c.get("/api/context/stories?region_codes=32.17").json()
    assert [s["id"] for s in j["data"]] == ["s1"]
    assert len(c.get("/api/context/stories?region_codes=32.17,32.73").json()["data"]) == 2
    j = c.get("/api/context/stories?region_codes=32.17&place_id=gedung-sate").json()
    assert [s["id"] for s in j["data"]] == ["s1"]  # s2 tanpa koordinat, beda wilayah
    _fake_upstream(monkeypatch, {"/stories": {"items": [
        {"id": "s3", "region_code": "32.73.09", "title": "Gedung Sate", "location": {"lat": -6.9026, "lon": 107.619}}]}})
    assert [s["id"] for s in c.get("/api/context/stories?region_codes=32.04&place_id=gedung-sate").json()["data"]] == ["s3"]
    # kisah di dekat tempat naik ke atas walaupun kurang populer (kasus Tahura: Gua Jepang & Gua Belanda)
    _fake_upstream(monkeypatch, {"/stories": {"items": [
        {"id": "pop1", "region_code": "32.04.40", "title": "Situ Patenggang", "location": {"lat": -7.167, "lon": 107.358}},
        {"id": "pop2", "region_code": "32.04.15", "title": "Cileunca", "location": {"lat": -7.198, "lon": 107.54}},
        {"id": "pop3", "region_code": "32.04.31", "title": "Cisanti"},
        {"id": "gua", "region_code": "32.04.06", "title": "Gua Jepang", "location": {"lat": -6.8562, "lon": 107.6327}}]}})
    j = c.get("/api/context/stories?region_codes=32.04&place_id=tahura-djuanda").json()["data"]
    assert j[0]["id"] == "gua" and j[0]["distance_km"] < 0.5
    _fake_upstream(monkeypatch, {})
    r = c.get("/api/context/stories?region_codes=32.17")
    assert r.status_code == 503 and r.json()["error"] == "UPSTREAM_ERROR"


def test_context_food_from_xplore(c, monkeypatch):
    from app import config
    monkeypatch.setattr(config, "XPLORE_API_KEY", "")
    fake = _fake_upstream(monkeypatch, {"/places": [
        {"id": 1, "name": "Batagor Dekat", "lat": -6.9030, "lon": 107.6195, "food_type": "jajanan", "is_open_now": True},
        {"id": 2, "name": "Kafe Jauh", "lat": -6.80, "lon": 107.60, "food_type": "kafe", "is_open_now": False}]})
    j = c.get("/api/context/food?lat=-6.9025&lon=107.6188").json()
    assert [f["name"] for f in j["data"]] == ["Batagor Dekat"] and j["data"][0]["cuisine"] == "Jajanan"
    assert "X-API-Key" not in fake.calls[0][2]
    monkeypatch.setattr(config, "XPLORE_API_KEY", "kunci-xplore")
    fake = _fake_upstream(monkeypatch, {"/public/eat-now": {"results": [
        {"place_id": 9, "name": "Mie Kocok", "food_type": "makanan_berat", "distance_km": 0.8, "halal": True}]}})
    j = c.get("/api/context/food?lat=-6.9025&lon=107.6188").json()
    assert j["data"][0]["distance_m"] == 800 and fake.calls[0][2]["X-API-Key"] == "kunci-xplore"


def _stop_ids(it):
    return [[s["place_snapshot"]["id"] for s in d["stops"]] for d in it["day_plans"]]


def test_add_remove_place_and_delete_itinerary(c):
    h, other = user(c, "edit@b.co"), user(c, "edit2@b.co")
    it = c.post("/api/itineraries", headers=h, json={"place_ids": ["gedung-sate", "museum-pos-indonesia"],
                "start_point": START, "start_date": next_weekday(1), "days": 1}).json()
    url = f"/api/itineraries/{it['id']}"
    first = it["order"][0]
    j = c.post(url + "/places", headers=h, json={"place_id": "taman-lansia", "after_place_id": first}).json()
    assert j["order"][1] == "taman-lansia" and "taman-lansia" in _stop_ids(j)[0]
    assert c.post(url + "/places", headers=h, json={"place_id": "taman-lansia"}).json()["error"] == "ALREADY_IN_ITINERARY"
    assert c.post(url + "/places", headers=h, json={"place_id": "tidak-ada"}).json()["error"] == "PLACE_NOT_FOUND"
    assert c.post(url + "/places", headers=other, json={"place_id": "taman-film"}).status_code == 403
    j = c.delete(url + "/places/taman-lansia", headers=h).json()
    assert "taman-lansia" not in j["order"] and "taman-lansia" not in _stop_ids(j)[0]
    c.delete(url + "/places/" + j["order"][0], headers=h)
    assert c.delete(url + "/places/" + j["order"][1], headers=h).json()["error"] == "LAST_PLACE"
    assert c.delete(url, headers=other).status_code == 403
    assert c.delete(url, headers=h).status_code == 204
    assert c.get(url, headers=h).status_code == 404


def test_meal_from_xplore(c, monkeypatch):
    h = user(c, "meal@b.co")
    day = next_weekday(1)  # Selasa
    it = c.post("/api/itineraries", headers=h, json={"place_ids": ["gedung-sate", "museum-pos-indonesia"],
                "start_point": START, "start_date": day, "days": 1}).json()
    url, first = f"/api/itineraries/{it['id']}", it["order"][0]
    _fake_upstream(monkeypatch, {"/places/21": {"id": 21, "name": "Pasar Cihapit", "lat": -6.9055, "lon": 107.6255,
                                                "category": "kuliner", "food_type": "makanan_berat", "open_time": "07:00",
                                                "close_time": "16:00", "closed_days": [6], "avg_visit_minutes": 45}})
    j = c.post(url + "/meals", headers=h, json={"xplore_id": 21, "after_place_id": first}).json()
    stops = j["day_plans"][0]["stops"]
    assert [s["place_snapshot"]["id"] for s in stops][:2] == [first, "xplore:21"]
    meal_stop = stops[1]["place_snapshot"]
    assert meal_stop["source"] == "bandung-xplore" and meal_stop["meal_id"] == j["meals"][0]["id"]
    assert stops[1]["visit_min"] == 45 and j["meals"][0]["date"] == day and j["needs_refresh"] is False
    assert c.post(url + "/meals", headers=h, json={"xplore_id": 21, "after_place_id": first}).json()["error"] == "ALREADY_IN_ITINERARY"
    assert c.post(url + "/meals", headers=h, json={"xplore_id": 21, "date": "2099-01-01"}).json()["error"] == "DATE_OUT_OF_RANGE"
    # ubah lama kunjungan: tempat katalog dan tempat makan lewat PATCH yang sama
    mid = j["meals"][0]["id"]
    j2 = c.patch(url, headers=h, json={"visit_min": {first: 30, mid: 90}}).json()
    st = {s["place_snapshot"]["id"]: s["visit_min"] for s in j2["day_plans"][0]["stops"]}
    assert st[first] == 30 and st["xplore:21"] == 90 and j2["meals"][0]["visit_min"] == 90
    assert c.patch(url, headers=h, json={"visit_min": {"curug-dago": 30}}).json()["error"] == "VALIDATION_ERROR"
    assert c.patch(url, headers=h, json={"visit_min": {first: 19}}).json()["error"] == "VALIDATION_ERROR"  # minimal 20
    # itinerary tetap bisa dibuka & diubah walaupun Xplore mati (pakai salinan)
    _fake_upstream(monkeypatch, {})
    assert c.get(url, headers=h).json()["meals"][0]["name"] == "Pasar Cihapit"
    j = c.delete(url + "/places/" + first, headers=h).json()
    assert "xplore:21" in _stop_ids(j)[0]  # makan pindah ke akhir hari
    assert c.post(url + "/meals", headers=h, json={"xplore_id": 99}).json()["error"] == "UPSTREAM_ERROR"
    # template tidak membawa stop kuliner
    c.patch(url, headers=h, json={"status": "selesai"})
    assert c.post(url + "/share", headers=h).json()["place_ids"] == j["order"]
    j = c.delete(url + "/meals/" + j["meals"][0]["id"], headers=h).json()
    assert j["meals"] == [] and "xplore:21" not in _stop_ids(j)[0]
    assert c.delete(url + "/meals/m_tidakada", headers=h).status_code == 404


def test_migration_adds_meals_column(tmp_path, monkeypatch):
    import sqlite3
    from app import config, db
    path = tmp_path / "old2.db"
    s = sqlite3.connect(path)
    s.execute("CREATE TABLE itineraries(id TEXT PRIMARY KEY, owner_id INTEGER NOT NULL, status TEXT NOT NULL, params TEXT"
              " NOT NULL, order_ids TEXT NOT NULL, locked_ids TEXT NOT NULL, plan TEXT NOT NULL, created_at TEXT NOT NULL,"
              " updated_at TEXT NOT NULL)")
    s.commit(); s.close()
    monkeypatch.setattr(config, "DB_PATH", str(path))
    db.init()
    assert {"meals", "agent_id"} <= {r[1] for r in sqlite3.connect(path).execute("PRAGMA table_info(itineraries)")}


def test_partner_template_and_promoted_place(c):
    adm, h = login(c, "admin@jr.test", "adminpass123"), user(c, "biz@b.co")
    body = {"title": "Jejak Sejarah Bandung Kota", "days": 1, "place_ids": ["gedung-sate", "museum-geologi"],
            "partner_label": "Rekomendasi Disbudpar Jabar", "description": "Sehari keliling gedung bersejarah."}
    assert c.post("/api/admin/templates", headers=h, json=body).status_code == 403
    assert c.post("/api/admin/templates", headers=adm, json={**body, "place_ids": ["xx"]}).json()["error"] == "PLACE_NOT_FOUND"
    t = c.post("/api/admin/templates", headers=adm, json=body).json()
    assert t["featured"] and t["sponsored"] and t["title"] == body["title"] and t["source_itinerary_id"] is None
    lst = c.get("/api/templates").json()["data"]
    assert lst[0]["id"] == t["id"]  # unggulan di urutan pertama
    j = c.patch(f"/api/admin/templates/{t['id']}", headers=adm, json={"partner_label": None, "featured": False}).json()
    assert not j["sponsored"] and not j["featured"]
    assert c.delete(f"/api/admin/templates/{t['id']}", headers=adm).status_code == 204
    assert c.delete(f"/api/admin/templates/{t['id']}", headers=adm).status_code == 404
    # tempat unggulan: paling atas di daftar & didahulukan sebagai pengganti saat hujan
    j = c.patch("/api/places/trans-studio-bandung", headers=adm, json={"promoted": True, "promo_label": "Promosi"}).json()
    assert j["promoted"] and j["promo_label"] == "Promosi"
    assert c.get("/api/places?limit=100").json()["data"][0]["id"] == "trans-studio-bandung"
    assert c.patch("/api/places/trans-studio-bandung", headers=h, json={"promoted": True}).status_code == 403
    c.patch("/api/places/trans-studio-bandung", headers=adm, json={"promoted": False, "promo_label": None})


def test_admin_stats(c, monkeypatch):
    adm, h = login(c, "admin@jr.test", "adminpass123"), user(c, "trend@b.co")
    c.post("/api/itineraries", headers=h, json={"place_ids": ["gedung-sate", "museum-geologi"], "start_point": START,
           "start_date": next_weekday(4), "days": 1, "travel_mode": "motor"})  # Jumat: Museum Geologi tutup
    key = c.post("/api/admin/api-keys", headers=adm, json={"name": "mitra-tren"}).json()["api_key"]
    c.get("/api/places?limit=1", headers={"X-API-Key": key})
    c.get("/api/places?limit=1", headers={"X-API-Key": key})
    assert c.get("/api/admin/stats", headers=h).status_code == 403
    s = c.get("/api/admin/stats?days=7", headers=adm).json()
    assert s["itineraries"]["total"] >= 1 and s["itineraries"]["by_travel_mode"].get("motor", 0) >= 1
    assert any(p["place_id"] == "gedung-sate" for p in s["top_places"])
    assert any(u["place_id"] == "museum-geologi" and u["reason"] == "CLOSED_ON_DAY" for u in s["often_unscheduled"])
    assert {"name": "mitra-tren", "calls": 2, "last_day": config.today().isoformat()} in s["api_usage"]
    assert s["range"]["days"] == 7 and "templates" in s and "users" in s


def test_migration_adds_business_columns(tmp_path, monkeypatch):
    import sqlite3
    from app import config, db
    path = tmp_path / "old3.db"
    s = sqlite3.connect(path)
    s.execute("CREATE TABLE templates(id TEXT PRIMARY KEY, source_itinerary_id TEXT UNIQUE, days INTEGER NOT NULL,"
              " place_ids TEXT NOT NULL, featured INTEGER NOT NULL DEFAULT 0, partner_label TEXT, created_at TEXT NOT NULL)")
    s.execute("CREATE TABLE places(id TEXT PRIMARY KEY, name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,"
              " region_code TEXT NOT NULL, category TEXT NOT NULL, opening_hours TEXT, default_visit_min INTEGER NOT NULL,"
              " outdoor INTEGER NOT NULL, verified INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, photo TEXT)")
    s.commit(); s.close()
    monkeypatch.setattr(config, "DB_PATH", str(path))
    db.init()
    con = sqlite3.connect(path)
    assert {"title", "description"} <= {r[1] for r in con.execute("PRAGMA table_info(templates)")}
    assert {"promoted", "promo_label", "description"} <= {r[1] for r in con.execute("PRAGMA table_info(places)")}
    assert con.execute("SELECT name FROM sqlite_master WHERE name='api_usage'").fetchone()


def test_admin_delete_place_and_released_template(c):
    adm, h = login(c, "admin@jr.test", "adminpass123"), user(c, "del@b.co")
    body = {"id": "tempat-hapus", "name": "Tempat Hapus", "lat": -6.9, "lon": 107.6, "region_code": "32.73.02",
            "category": "taman", "default_visit_min": 30, "outdoor": True,
            "opening_hours": {d: ["06:00", "21:00"] for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")}}
    assert c.post("/api/places", headers=adm, json=body).status_code == 201
    it = c.post("/api/itineraries", headers=h, json={"place_ids": ["tempat-hapus", "gedung-sate"], "start_point": START,
                "start_date": next_weekday(1), "days": 1}).json()
    c.patch(f"/api/itineraries/{it['id']}", headers=h, json={"status": "selesai"})
    t = c.post(f"/api/itineraries/{it['id']}/share", headers=h).json()  # template rilisan pengguna
    solo = c.post("/api/admin/templates", headers=adm, json={"title": "Satu tempat", "days": 1,
                  "place_ids": ["tempat-hapus"]}).json()
    # edit tempat (admin) dan larangan untuk pengguna biasa
    assert c.patch("/api/places/tempat-hapus", headers=adm, json={"name": "Tempat Baru"}).json()["name"] == "Tempat Baru"
    assert c.delete("/api/places/tempat-hapus", headers=h).status_code == 403
    assert c.delete("/api/places/tempat-hapus", headers=adm).status_code == 204
    assert c.get("/api/places/tempat-hapus").status_code == 404
    assert c.delete("/api/places/tempat-hapus", headers=adm).status_code == 404
    tpls = {x["id"]: x for x in c.get("/api/templates?limit=100").json()["data"]}
    assert tpls[t["id"]]["place_ids"] == ["gedung-sate"] and solo["id"] not in tpls  # yang kosong ikut terhapus
    j = c.get(f"/api/itineraries/{it['id']}", headers=h).json()
    assert j["needs_refresh"] is True  # itinerary pengguna tetap bisa dibuka
    # hapus template rilisan pengguna
    assert c.delete(f"/api/admin/templates/{t['id']}", headers=h).status_code == 403
    assert c.delete(f"/api/admin/templates/{t['id']}", headers=adm).status_code == 204
    assert t["id"] not in {x["id"] for x in c.get("/api/templates?limit=100").json()["data"]}
    assert c.get(f"/api/itineraries/{it['id']}", headers=h).status_code == 200


def test_agents_flow(c):
    from urllib.parse import unquote
    adm, h, other = login(c, "admin@jr.test", "adminpass123"), user(c, "trip@b.co"), user(c, "trip2@b.co")
    base = {"name": "Agen Uji Lembang", "services": ["pemandu", "transportasi"], "vehicle": "Mobil 6 kursi",
            "price_from": 700000, "whatsapp": "0812-3456-7890", "coverage": ["32.17"]}
    assert c.post("/api/admin/agents", headers=h, json=base).status_code == 403
    assert c.post("/api/admin/agents", headers=adm, json={**base, "coverage": ["bandung"]}).status_code == 422
    assert c.post("/api/admin/agents", headers=adm, json={**base, "services": ["kuliner"]}).status_code == 422
    a1 = c.post("/api/admin/agents", headers=adm, json=base).json()
    assert a1["whatsapp"] == "6281234567890" and a1["active"] and a1["services"] == ["pemandu", "transportasi"]
    a2 = c.post("/api/admin/agents", headers=adm, json={**base, "name": "Agen Uji Kota", "services": ["pemandu"],
                "price_from": 400000, "coverage": ["32.73"], "whatsapp": "+62 811 111 1111"}).json()
    # daftar publik: tanpa nomor WA, yang paling cocok dengan wilayah rencana di atas
    lst = c.get("/api/agents?place_ids=tangkuban-parahu,orchid-forest-cikole").json()["data"]
    mine = [x for x in lst if x["id"] in (a1["id"], a2["id"])]
    assert mine[0]["id"] == a1["id"] and mine[0]["recommended"] and "whatsapp" not in mine[0]
    assert all(x["id"] != a1["id"] for x in c.get("/api/agents?service=transportasi").json()["data"]
               if x["id"] == a2["id"])
    assert a2["id"] not in {x["id"] for x in c.get("/api/agents?service=transportasi").json()["data"]}
    # pilih agen saat membuat itinerary, lalu ganti & batalkan lewat PATCH
    it = c.post("/api/itineraries", headers=h, json={"place_ids": ["gedung-sate"], "start_point": START,
                "start_date": next_weekday(1), "days": 2, "agent_id": a1["id"]}).json()
    assert it["agent"]["id"] == a1["id"] and it["agent"]["vehicle"] == "Mobil 6 kursi"
    url = f"/api/itineraries/{it['id']}"
    assert c.patch(url, headers=h, json={"agent_id": "agt_tidakada"}).json()["error"] == "AGENT_NOT_FOUND"
    assert c.patch(url, headers=h, json={"agent_id": a2["id"]}).json()["agent"]["id"] == a2["id"]
    assert c.patch(url, headers=h, json={"agent_id": None}).json()["agent"] is None
    assert c.patch(url, headers=h, json={"status": "selesai"}).json()["agent"] is None  # field lain tidak mengubah agen
    assert c.get(f"/api/agents?itinerary_id={it['id']}", headers=other).status_code == 403
    # hubungi lewat WhatsApp: pesan terisi dari itinerary
    j = c.post(f"/api/agents/{a1['id']}/contact", headers=h, json={"itinerary_id": it["id"], "people": 4}).json()
    assert j["whatsapp_url"].startswith("https://wa.me/6281234567890?text=")
    assert "Gedung Sate" in unquote(j["whatsapp_url"]) and "4 orang" in j["message"]
    assert c.post(f"/api/agents/{a1['id']}/contact").json()["whatsapp_url"].startswith("https://wa.me/")  # tanpa login
    assert c.post(f"/api/agents/{a1['id']}/contact", json={"itinerary_id": it["id"]}).status_code == 401
    # admin: edit, nonaktifkan, jumlah lead, hapus
    assert c.patch(f"/api/admin/agents/{a1['id']}", headers=adm, json={"price_from": 750000}).json()["price_from"] == 750000
    assert c.patch(f"/api/admin/agents/{a1['id']}", headers=adm, json={"coverage": ["xx"]}).status_code == 422
    assert c.patch(f"/api/admin/agents/{a1['id']}", headers=adm, json={"whatsapp": "08123"}).status_code == 422
    c.patch(f"/api/admin/agents/{a2['id']}", headers=adm, json={"active": False})
    assert a2["id"] not in {x["id"] for x in c.get("/api/agents").json()["data"]}
    assert c.get(f"/api/agents/{a2['id']}").status_code == 404
    rows = {x["id"]: x for x in c.get("/api/admin/agents", headers=adm).json()["data"]}
    assert rows[a1["id"]]["leads"] == {"contact": 2, "select": 1} and rows[a2["id"]]["leads"]["select"] == 1
    assert any(x["agent_id"] == a1["id"] and x["contacts"] == 2 for x in c.get("/api/admin/stats", headers=adm).json()["agent_leads"])
    c.patch(url, headers=h, json={"agent_id": a1["id"]})
    assert c.delete(f"/api/admin/agents/{a1['id']}", headers=adm).status_code == 204
    assert c.get(url, headers=h).json()["agent"] is None
    assert c.delete(f"/api/admin/agents/{a1['id']}", headers=adm).status_code == 404
