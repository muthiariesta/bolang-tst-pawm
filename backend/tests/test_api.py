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


def _stop_ids(it):
    return [[s["place_snapshot"]["id"] for s in d["stops"]] for d in it["day_plans"]]


def test_add_place_and_delete_itinerary(c):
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
    assert c.delete(url + "/places/taman-lansia", headers=h).status_code in (404, 405)  # tidak ada di API v1.3
    assert c.delete(url, headers=other).status_code == 403
    assert c.delete(url, headers=h).status_code == 204
    assert c.get(url, headers=h).status_code == 404


def test_meal_from_xplore(c, monkeypatch):
    h = user(c, "meal@b.co")
    day = next_weekday(1)  # Selasa
    it = c.post("/api/itineraries", headers=h, json={"place_ids": ["gedung-sate", "museum-pos-indonesia"],
                "start_point": START, "start_date": day, "days": 1}).json()
    url, first = f"/api/itineraries/{it['id']}", it["order"][0]
    hours = {d: ["07:00", "16:00"] for d in ("mon", "tue", "wed", "thu", "fri", "sat")} | {"sun": None}
    cihapit = {"xplore_id": 21, "name": "Pasar Cihapit", "lat": -6.9055, "lon": 107.6255, "food_type": "Makanan berat",
               "opening_hours": hours, "default_visit_min": 45}  # bentuk yang dikirim layanan integrasi
    assert c.post(url + "/meals", headers=h, json={"xplore_id": 21}).status_code == 422  # core tidak memanggil Xplore
    bad = {**cihapit, "opening_hours": {"mon": ["07:00", "16:00"]}}
    assert c.post(url + "/meals", headers=h, json={"place": bad}).status_code == 422
    j = c.post(url + "/meals", headers=h, json={"place": cihapit, "after_place_id": first}).json()
    stops = j["day_plans"][0]["stops"]
    assert [s["place_snapshot"]["id"] for s in stops][:2] == [first, "xplore:21"]
    meal_stop = stops[1]["place_snapshot"]
    assert meal_stop["source"] == "bandung-xplore" and meal_stop["meal_id"] == j["meals"][0]["id"]
    assert stops[1]["visit_min"] == 45 and j["meals"][0]["date"] == day and j["needs_refresh"] is False
    assert c.post(url + "/meals", headers=h, json={"place": cihapit, "after_place_id": first}).json()["error"] == "ALREADY_IN_ITINERARY"
    assert c.post(url + "/meals", headers=h, json={"place": cihapit, "date": "2099-01-01"}).json()["error"] == "DATE_OUT_OF_RANGE"
    # lama makan dari pengguna dipakai kalau dikirim
    j2 = c.post(url + "/meals", headers=h, json={"place": {**cihapit, "xplore_id": 22}, "visit_min": 90}).json()
    assert j2["meals"][1]["visit_min"] == 90
    # itinerary memakai salinan data, jadi tidak bergantung pada Xplore
    assert c.get(url, headers=h).json()["meals"][0]["name"] == "Pasar Cihapit"
    # template membawa stop kuliner terpisah dari place_ids (hari ke-, tanpa tanggal)
    c.patch(url, headers=h, json={"status": "selesai"})
    t = c.post(url + "/share", headers=h).json()
    assert t["place_ids"] == j["order"]
    assert t["meals"][0] == {"xplore_id": 21, "name": "Pasar Cihapit", "food_type": "Makanan berat", "day": 1,
                             "after_place_id": first, "visit_min": 45}
    assert c.get("/api/templates?limit=100").json()["data"][0]["meals"][0]["xplore_id"] == 21
    # tempat makan yang tidak terjadwal tetap ikut (aplikasi menjadwalkan ulang saat template dipakai)
    assert [m["xplore_id"] for m in t["meals"]] == [21, 22]


def test_reshare_adds_meals_to_old_template(c):
    from app import db
    h = user(c, "reshare@b.co")
    it = c.post("/api/itineraries", headers=h, json={"place_ids": ["gedung-sate"], "start_point": START,
                "start_date": next_weekday(2), "days": 1}).json()
    url = f"/api/itineraries/{it['id']}"
    c.patch(url, headers=h, json={"status": "selesai"})
    t = c.post(url + "/share", headers=h).json()
    assert t["meals"] == []
    hours = {d: ["07:00", "20:00"] for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")}
    meal = {"xplore_id": 31, "name": "Kopi Sate", "lat": -6.902, "lon": 107.618, "food_type": "Kafe",
            "opening_hours": hours, "default_visit_min": 40}
    c.post(url + "/meals", headers=h, json={"place": meal})
    t2 = c.post(url + "/share", headers=h).json()  # bagikan ulang
    assert t2["id"] == t["id"] and [m["xplore_id"] for m in t2["meals"]] == [31]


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


def test_admin_template_moderation(c):
    adm, h = login(c, "admin@jr.test", "adminpass123"), user(c, "biz@b.co")
    it = c.post("/api/itineraries", headers=h, json={"place_ids": ["gedung-sate", "museum-geologi"], "start_point": START,
                "start_date": next_weekday(1), "days": 1}).json()
    c.patch(f"/api/itineraries/{it['id']}", headers=h, json={"status": "selesai"})
    t = c.post(f"/api/itineraries/{it['id']}/share", headers=h).json()
    # admin tidak membuat template sendiri; template hanya berasal dari itinerary pengguna
    assert c.post("/api/admin/templates", headers=adm, json={"title": "X", "days": 1, "place_ids": ["gedung-sate"]}).status_code in (404, 405)
    url = f"/api/admin/templates/{t['id']}"
    assert c.patch(url, headers=h, json={"title": "Judul curang"}).status_code == 403
    assert c.patch(url, headers=adm, json={"featured": True}).status_code == 422  # field lama diabaikan
    j = c.patch(url, headers=adm, json={"title": "Sejarah Bandung Kota", "description": "Sehari di pusat kota."}).json()
    assert j["title"] == "Sejarah Bandung Kota" and j["description"] == "Sehari di pusat kota."
    assert c.delete(url, headers=adm).status_code == 204
    assert c.delete(url, headers=adm).status_code == 404
    assert c.get(f"/api/itineraries/{it['id']}", headers=h).status_code == 200  # itinerary asal tetap ada
    # tempat unggulan sudah tidak ada di v1.3
    assert "promoted" not in c.get("/api/places/trans-studio-bandung").json()


def test_api_key_usage_and_removed_stats(c):
    adm = login(c, "admin@jr.test", "adminpass123")
    key = c.post("/api/admin/api-keys", headers=adm, json={"name": "mitra-uji"}).json()["api_key"]
    assert c.get("/api/places?limit=1", headers={"X-API-Key": key}).status_code == 200
    k = [x for x in c.get("/api/admin/api-keys", headers=adm).json()["data"] if x["name"] == "mitra-uji"][0]
    assert k["last_used_at"] is not None
    assert c.get("/api/admin/stats", headers=adm).status_code == 404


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
    assert "description" in {r[1] for r in con.execute("PRAGMA table_info(places)")}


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
    it2 = c.post("/api/itineraries", headers=h, json={"place_ids": ["tempat-hapus"], "start_point": START,
                 "start_date": next_weekday(1), "days": 1}).json()
    c.patch(f"/api/itineraries/{it2['id']}", headers=h, json={"status": "selesai"})
    solo = c.post(f"/api/itineraries/{it2['id']}/share", headers=h).json()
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


def make_agent(c, adm, email, data):
    """Agen hanya dibuat lewat pengajuan yang disetujui admin."""
    ap = c.post("/api/agent-applications", headers=user(c, email), json=data).json()
    aid = c.patch(f"/api/admin/agent-applications/{ap['id']}", headers=adm, json={"action": "setujui"}).json()["agent_id"]
    a = [x for x in c.get("/api/admin/agents", headers=adm).json()["data"] if x["id"] == aid][0]
    a.pop("leads")
    return a


def test_agents_flow(c):
    from urllib.parse import unquote
    adm, h, other = login(c, "admin@jr.test", "adminpass123"), user(c, "trip@b.co"), user(c, "trip2@b.co")
    base = {"name": "Agen Uji Lembang", "whatsapp": "0812-2345-6789", "services": ["pemandu", "transportasi"],
            "vehicle": "Mobil", "capacity": 6, "price_guide_per_hour": 30000, "price_transport_per_hour": 55000}
    # admin tidak bisa menambah agen; agen hanya lahir dari pengajuan yang disetujui
    assert c.post("/api/admin/agents", headers=adm, json=base).status_code == 405
    assert c.post("/api/agent-applications", headers=h, json={**base, "services": ["kuliner"]}).status_code == 422
    assert c.post("/api/agent-applications", headers=h, json={**base, "services": []}).status_code == 422
    # field wajib per layanan
    r = c.post("/api/agent-applications", headers=h, json={**base, "capacity": None})
    assert r.status_code == 422 and "kapasitas" in r.json()["message"]
    assert c.post("/api/agent-applications", headers=h, json={**base, "price_guide_per_hour": None}).status_code == 422
    a1 = make_agent(c, adm, "ag1@b.co", base)
    assert a1["whatsapp"] == "6281223456789" and a1["services"] == ["pemandu", "transportasi"]
    assert set(a1) == {"id", "name", "whatsapp", "services", "vehicle", "capacity", "price_guide_per_day",
                       "price_transport", "created_at", "updated_at", "price_guide_per_hour",
                       "price_transport_per_hour", "min_hours", "user_id"}
    assert a1["min_hours"] == 4 and a1["price_transport"] == 55000 * 8  # field per hari lama = per jam x 8
    # pemandu saja: field transportasi yang ikut terkirim dikosongkan
    a2 = make_agent(c, adm, "ag2@b.co", {**base, "name": "Agen Uji Kota", "services": ["pemandu"],
                    "price_guide_per_hour": 25000, "whatsapp": "+62 811 111 1111"})
    assert a2["vehicle"] is None and a2["capacity"] is None and a2["price_transport_per_hour"] is None
    a3 = make_agent(c, adm, "ag3@b.co", {"name": "Agen Uji Mobil", "whatsapp": "081300001111",
                    "services": ["transportasi"], "vehicle": "Minibus", "capacity": 12, "price_transport": 900000})
    assert a3["price_guide_per_hour"] is None and a3["price_transport_per_hour"] == 113000  # aplikasi lama: 900 rb/8
    # daftar publik: tanpa nomor WA, urut harga termurah untuk layanan yang difilter
    lst = c.get("/api/agents").json()["data"]
    assert "whatsapp" not in lst[0] and {a1["id"], a2["id"], a3["id"]} <= {x["id"] for x in lst}
    tr = [x["id"] for x in c.get("/api/agents?service=transportasi").json()["data"]]
    assert a2["id"] not in tr and tr.index(a1["id"]) < tr.index(a3["id"])  # 55 rb/jam sebelum 113 rb/jam
    pm = [x["id"] for x in c.get("/api/agents?service=pemandu").json()["data"]]
    assert a3["id"] not in pm and pm.index(a2["id"]) < pm.index(a1["id"])  # 25 rb/jam sebelum 30 rb/jam
    assert c.get(f"/api/agents/{a1['id']}").json()["capacity"] == 6
    # pilih agen saat membuat itinerary, lalu ganti & batalkan lewat PATCH
    it = c.post("/api/itineraries", headers=h, json={"place_ids": ["gedung-sate"], "start_point": START,
                "start_date": next_weekday(1), "days": 2, "agent_id": a1["id"]}).json()
    assert it["agent"]["id"] == a1["id"] and it["agent"]["capacity"] == 6 and it["agent"]["price_transport_per_hour"] == 55000
    url = f"/api/itineraries/{it['id']}"
    assert c.patch(url, headers=h, json={"agent_id": "agt_tidakada"}).json()["error"] == "AGENT_NOT_FOUND"
    assert c.patch(url, headers=h, json={"agent_id": a2["id"]}).json()["agent"]["id"] == a2["id"]
    assert c.patch(url, headers=h, json={"agent_id": None}).json()["agent"] is None
    assert c.patch(url, headers=h, json={"status": "selesai"}).json()["agent"] is None  # field lain tidak mengubah agen
    # hubungi lewat WhatsApp: pesan terisi dari itinerary
    j = c.post(f"/api/agents/{a1['id']}/contact", headers=h, json={"itinerary_id": it["id"], "people": 4}).json()
    assert j["whatsapp_url"].startswith("https://wa.me/6281223456789?text=")
    assert "Gedung Sate" in unquote(j["whatsapp_url"]) and "4 orang" in j["message"]
    assert c.post(f"/api/agents/{a1['id']}/contact").json()["whatsapp_url"].startswith("https://wa.me/")  # tanpa login
    assert c.post(f"/api/agents/{a1['id']}/contact", json={"itinerary_id": it["id"]}).status_code == 401
    assert c.post(f"/api/agents/{a1['id']}/contact", headers=other, json={"itinerary_id": it["id"]}).status_code == 403
    # admin: edit, jumlah lead, hapus
    assert c.patch(f"/api/admin/agents/{a1['id']}", headers=adm, json={"price_transport_per_hour": 60000}).json()["price_transport_per_hour"] == 60000
    assert c.patch(f"/api/admin/agents/{a1['id']}", headers=adm, json={"whatsapp": "08123"}).status_code == 422
    assert c.patch(f"/api/admin/agents/{a1['id']}", headers=adm, json={}).status_code == 422
    j = c.patch(f"/api/admin/agents/{a1['id']}", headers=adm, json={"services": ["pemandu"]}).json()
    assert j["services"] == ["pemandu"] and j["vehicle"] is None and j["price_guide_per_hour"] == 30000
    assert c.patch(f"/api/admin/agents/{a1['id']}", headers=adm, json={"services": ["pemandu", "transportasi"]}).status_code == 422
    j = c.patch(f"/api/admin/agents/{a1['id']}", headers=adm, json={"services": ["pemandu", "transportasi"],
                "vehicle": "Mobil", "capacity": 6, "price_transport_per_hour": 55000}).json()
    assert j["services"] == ["pemandu", "transportasi"] and j["capacity"] == 6
    assert c.patch(f"/api/admin/agents/{a1['id']}", headers=adm, json={"name": None}).status_code == 422
    assert c.patch(f"/api/admin/agents/{a1['id']}", headers=h, json={"name": "Curang"}).status_code == 403
    rows = {x["id"]: x for x in c.get("/api/admin/agents", headers=adm).json()["data"]}
    assert rows[a1["id"]]["leads"] == {"contact": 2, "select": 1} and rows[a2["id"]]["leads"]["select"] == 1
    assert rows[a1["id"]]["whatsapp"] == "6281223456789"
    c.patch(url, headers=h, json={"agent_id": a1["id"]})
    assert c.delete(f"/api/admin/agents/{a1['id']}", headers=adm).status_code == 204
    assert c.get(url, headers=h).json()["agent"] is None
    assert c.get(f"/api/agents/{a1['id']}").status_code == 404
    assert c.delete(f"/api/admin/agents/{a1['id']}", headers=adm).status_code == 404


def test_migration_agents_v12_to_v13(tmp_path, monkeypatch):
    """Tabel agen v1.2 (coverage, verified, active, price_from, ...) dibuat ulang hanya dengan field form agen."""
    import sqlite3
    from app import config, db
    path = tmp_path / "v12.db"
    s = sqlite3.connect(path)
    s.execute("CREATE TABLE agents(id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, services TEXT NOT NULL,"
              " vehicle TEXT, price_from INTEGER, price_unit TEXT NOT NULL DEFAULT 'grup', whatsapp TEXT NOT NULL,"
              " coverage TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 1, trips_count INTEGER,"
              " active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)")
    s.execute("INSERT INTO agents VALUES('agt_lama','Agen Lama',NULL,'[\"pemandu\"]',NULL,300000,'grup',"
              "'6281200000000','[]',1,NULL,1,'2026-12-01','2026-12-01')")
    s.commit(); s.close()
    monkeypatch.setattr(config, "DB_PATH", str(path))
    db.init()
    db.init()  # aman dijalankan berulang
    with db.conn() as con:
        cols = [r[1] for r in con.execute("PRAGMA table_info(agents)")]
        a = db.agent_dict(con.execute("SELECT * FROM agents").fetchone())
    assert cols == ["id", "name", "whatsapp", "services", "vehicle", "capacity", "price_guide_per_day",
                    "price_transport", "created_at", "updated_at", "price_guide_per_hour", "price_transport_per_hour",
                    "min_hours", "user_id"]
    assert a["name"] == "Agen Lama" and a["whatsapp"] == "6281200000000" and a["services"] == ["pemandu"]


def test_migration_agents_v13_to_v14_hourly(tmp_path, monkeypatch):
    """Agen v1.3 (harga per hari) mendapat tarif per jam = harga per hari / 8, dibulatkan ke ribuan."""
    import sqlite3
    from app import config, db
    path = tmp_path / "v13.db"
    s = sqlite3.connect(path)
    s.execute("CREATE TABLE agents(id TEXT PRIMARY KEY, name TEXT NOT NULL, whatsapp TEXT NOT NULL, services TEXT NOT NULL,"
              " vehicle TEXT, capacity INTEGER, price_guide_per_day INTEGER, price_transport INTEGER,"
              " created_at TEXT NOT NULL, updated_at TEXT NOT NULL)")
    s.execute("INSERT INTO agents VALUES('agt_v13','Agen V13','6281200000000','[\"pemandu\",\"transportasi\"]',"
              "'Mobil',6,250000,450000,'2026-12-01','2026-12-01')")
    s.commit(); s.close()
    monkeypatch.setattr(config, "DB_PATH", str(path))
    db.init()
    db.init()
    with db.conn() as con:
        a = db.agent_dict(con.execute("SELECT * FROM agents").fetchone())
    assert (a["price_guide_per_hour"], a["price_transport_per_hour"], a["min_hours"], a["user_id"]) == (31000, 56000, 4, None)


def test_templates_search_by_place(c):
    h = user(c, "cari@b.co")
    it = c.post("/api/itineraries", headers=h, json={"place_ids": ["gedung-sate", "museum-geologi"], "start_point": START,
                "start_date": next_weekday(1), "days": 1}).json()
    c.patch(f"/api/itineraries/{it['id']}", headers=h, json={"status": "selesai"})
    t = c.post(f"/api/itineraries/{it['id']}/share", headers=h).json()
    hits = c.get("/api/templates?q=geologi").json()["data"]
    assert t["id"] in [x["id"] for x in hits]
    assert t["id"] not in [x["id"] for x in c.get("/api/templates?q=kawah putih").json()["data"]]


def test_agent_application_and_booking_flow(c):
    adm = login(c, "admin@jr.test", "adminpass123")
    trav, owner = user(c, "wisata@bk.co"), user(c, "agen@bk.co")
    form = {"name": "Agen Pengajuan", "whatsapp": "0812-1111-2222", "services": ["pemandu", "transportasi"],
            "vehicle": "Mobil", "capacity": 6, "price_guide_per_hour": 30000, "price_transport_per_hour": 50000,
            "min_hours": 4}
    # pengajuan: satu yang ditinjau per akun, ditolak wajib alasan, lalu ajukan ulang dan disetujui
    ap = c.post("/api/agent-applications", headers=owner, json=form).json()
    assert ap["status"] == "ditinjau"
    assert c.post("/api/agent-applications", headers=owner, json=form).json()["error"] == "APPLICATION_PENDING"
    assert c.get("/api/admin/agent-applications", headers=owner).status_code == 403
    assert ap["id"] in [x["id"] for x in c.get("/api/admin/agent-applications?status=ditinjau", headers=adm).json()["data"]]
    url = f"/api/admin/agent-applications/{ap['id']}"
    assert c.patch(url, headers=adm, json={"action": "tolak"}).status_code == 422
    j = c.patch(url, headers=adm, json={"action": "tolak", "reason": "Nomor WhatsApp tidak bisa dihubungi"}).json()
    assert j["status"] == "ditolak" and c.get("/api/agent-applications/me", headers=owner).json()["reject_reason"]
    assert c.patch(url, headers=adm, json={"action": "setujui"}).json()["error"] == "INVALID_STATUS"
    ap2 = c.post("/api/agent-applications", headers=owner, json=form).json()
    ok = c.patch(f"/api/admin/agent-applications/{ap2['id']}", headers=adm, json={"action": "setujui"}).json()
    agent_id = ok["agent_id"]
    assert ok["status"] == "disetujui" and c.get("/api/auth/me", headers=owner).json()["agent_id"] == agent_id
    assert c.post("/api/agent-applications", headers=owner, json=form).json()["error"] == "ALREADY_AGENT"
    assert c.get("/api/agent/bookings", headers=trav).json()["error"] == "NOT_AGENT"
    # wisatawan: perkiraan biaya per jam dari itinerary, lalu pesan
    it = c.post("/api/itineraries", headers=trav, json={"place_ids": ["gedung-sate", "museum-geologi"],
                "start_point": START, "start_date": next_weekday(1), "days": 1}).json()
    est = {x["id"]: x["estimate"] for x in c.get(f"/api/itineraries/{it['id']}/agents", headers=trav).json()["data"]}
    e = est[agent_id]
    assert e["rate_per_hour"] == 80000 and e["days"][0]["billed_hours"] >= 4
    assert e["total"] == round(e["total_hours"] * 80000)
    assert c.get(f"/api/itineraries/{it['id']}/agents", headers=owner).status_code == 403
    body = {"itinerary_id": it["id"], "agent_id": agent_id, "people": 4, "pickup_point": "Stasiun Bandung",
            "pickup_time": "07:30", "whatsapp": "0812-3456-7890", "note": "Ada orang tua"}
    assert c.post("/api/bookings", headers=trav, json={**body, "people": 9}).json()["error"] == "OVER_CAPACITY"
    bk = c.post("/api/bookings", headers=trav, json=body).json()
    assert bk["status"] == "menunggu" and bk["agent"]["whatsapp"] is None and bk["estimate"]["total"] == e["total"]
    assert c.post("/api/bookings", headers=trav, json=body).json()["error"] == "BOOKING_EXISTS"
    # agen: nomor wisatawan tersembunyi sampai diterima; tolak wajib alasan
    inbox = c.get("/api/agent/bookings?status=menunggu", headers=owner).json()
    row = inbox["data"][0]
    assert row["id"] == bk["id"] and row["whatsapp"] is None and row["itinerary"]["day_plans"][0]["places"]
    act = f"/api/agent/bookings/{bk['id']}"
    assert c.patch(act, headers=owner, json={"action": "selesai"}).json()["error"] == "INVALID_STATUS"
    assert c.patch(act, headers=owner, json={"action": "tolak"}).status_code == 422
    assert c.patch(act, headers=trav, json={"action": "terima"}).status_code == 403
    acc = c.patch(act, headers=owner, json={"action": "terima"}).json()
    assert acc["status"] == "diterima" and acc["whatsapp"] == "6281234567890"
    mine = c.get(f"/api/bookings?itinerary_id={it['id']}", headers=trav).json()["data"][0]
    assert mine["status"] == "diterima" and mine["agent"]["whatsapp"] == "6281211112222"
    assert c.delete(f"/api/admin/agents/{agent_id}", headers=adm).json()["error"] == "AGENT_HAS_ACTIVE_BOOKINGS"
    pay = f"/api/agent/bookings/{bk['id']}/payment"
    assert c.patch(pay, headers=owner, json={"payment_status": "dp", "final_price": 1000000}).status_code == 422
    dp = c.patch(pay, headers=owner, json={"payment_status": "dp", "final_price": 1000000, "paid_amount": 400000,
                 "note": "DP transfer"}).json()
    assert (dp["final_price"], dp["payment_status"], dp["paid_amount"]) == (1000000, "dp", 400000)
    seen = c.get(f"/api/bookings?itinerary_id={it['id']}", headers=trav).json()["data"][0]
    assert seen["payment_status"] == "dp" and seen["paid_amount"] == 400000  # wisatawan ikut melihat
    assert c.patch(pay, headers=trav, json={"payment_status": "lunas"}).status_code == 403
    assert c.patch(act, headers=owner, json={"action": "selesai"}).json()["status"] == "selesai"
    lunas = c.patch(pay, headers=owner, json={"payment_status": "lunas"}).json()
    assert lunas["paid_amount"] == 1000000 and lunas["final_price"] == 1000000
    assert c.get("/api/agent/bookings?status=riwayat", headers=owner).json()["total"] == 1
    # pesanan kedua ditolak dengan alasan, pesanan ketiga dibatalkan wisatawan
    bk2 = c.post("/api/bookings", headers=trav, json=body).json()
    rej = c.patch(f"/api/agent/bookings/{bk2['id']}", headers=owner,
                  json={"action": "tolak", "reason": "Jadwal di tanggal itu sudah penuh"}).json()
    assert rej["status"] == "ditolak" and rej["whatsapp"] is None
    assert c.patch(f"/api/agent/bookings/{bk2['id']}/payment", headers=owner,
                   json={"payment_status": "lunas"}).json()["error"] == "INVALID_STATUS"
    bk3 = c.post("/api/bookings", headers=trav, json=body).json()
    other = user(c, "lain@bk.co")
    assert c.patch(f"/api/bookings/{bk3['id']}", headers=other, json={"status": "dibatalkan"}).status_code == 403
    assert c.patch(f"/api/bookings/{bk3['id']}", headers=trav, json={"status": "dibatalkan"}).json()["status"] == "dibatalkan"
    assert c.post("/api/bookings", headers=owner, json={**body}).status_code == 403  # itinerary milik orang lain
