import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

from . import config, security

SEED = Path(__file__).parent / "seed" / "places.json"

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, name TEXT,
  password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS places(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,
  region_code TEXT NOT NULL, category TEXT NOT NULL, opening_hours TEXT,
  default_visit_min INTEGER NOT NULL, outdoor INTEGER NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, photo TEXT, description TEXT);
CREATE TABLE IF NOT EXISTS itineraries(
  id TEXT PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id), status TEXT NOT NULL,
  params TEXT NOT NULL, order_ids TEXT NOT NULL, locked_ids TEXT NOT NULL, plan TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, meals TEXT NOT NULL DEFAULT '[]', agent_id TEXT);
CREATE TABLE IF NOT EXISTS templates(
  id TEXT PRIMARY KEY, source_itinerary_id TEXT UNIQUE, days INTEGER NOT NULL,
  place_ids TEXT NOT NULL, featured INTEGER NOT NULL DEFAULT 0, partner_label TEXT,
  created_at TEXT NOT NULL, title TEXT, description TEXT, meals TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS api_keys(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, prefix TEXT NOT NULL,
  key_hash TEXT UNIQUE NOT NULL, active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL, last_used_at TEXT);
CREATE TABLE IF NOT EXISTS agents(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, whatsapp TEXT NOT NULL, services TEXT NOT NULL, vehicle TEXT,
  capacity INTEGER, price_guide_per_day INTEGER, price_transport INTEGER,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, price_guide_per_hour INTEGER, price_transport_per_hour INTEGER,
  min_hours INTEGER NOT NULL DEFAULT 4, user_id INTEGER REFERENCES users(id));
CREATE TABLE IF NOT EXISTS agent_leads(
  id INTEGER PRIMARY KEY AUTOINCREMENT, agent_id TEXT NOT NULL, kind TEXT NOT NULL, user_id INTEGER,
  itinerary_id TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bookings(
  id TEXT PRIMARY KEY, itinerary_id TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id),
  agent_id TEXT NOT NULL, services TEXT NOT NULL, people INTEGER NOT NULL, pickup_point TEXT NOT NULL,
  pickup_time TEXT NOT NULL, whatsapp TEXT NOT NULL, note TEXT, status TEXT NOT NULL, reject_reason TEXT,
  estimate TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, final_price INTEGER,
  payment_status TEXT NOT NULL DEFAULT 'belum', paid_amount INTEGER NOT NULL DEFAULT 0, payment_note TEXT);
CREATE TABLE IF NOT EXISTS agent_applications(
  id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), status TEXT NOT NULL, data TEXT NOT NULL,
  reject_reason TEXT, agent_id TEXT, created_at TEXT NOT NULL, reviewed_at TEXT);
"""


def now() -> str:
    return datetime.now(config.WIB).isoformat(timespec="seconds")


@contextmanager
def conn():
    Path(config.DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(config.DB_PATH)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    try:
        yield c
        c.commit()
    finally:
        c.close()


def init():
    with conn() as c:
        c.executescript(SCHEMA)
        cols = {r[1] for r in c.execute("PRAGMA table_info(places)")}
        if "photo" not in cols:  # migrasi database lama tanpa kolom foto
            c.execute("ALTER TABLE places ADD COLUMN photo TEXT")
        if "description" not in cols:  # migrasi database lama tanpa kolom deskripsi
            c.execute("ALTER TABLE places ADD COLUMN description TEXT")
        tcols = {r[1] for r in c.execute("PRAGMA table_info(templates)")}
        if "title" not in tcols:  # template mitra punya judul dan deskripsi sendiri
            c.execute("ALTER TABLE templates ADD COLUMN title TEXT")
            c.execute("ALTER TABLE templates ADD COLUMN description TEXT")
        if "meals" not in {r[1] for r in c.execute("PRAGMA table_info(templates)")}:  # tempat makan Xplore di template
            c.execute("ALTER TABLE templates ADD COLUMN meals TEXT NOT NULL DEFAULT '[]'")
        icols = {r[1] for r in c.execute("PRAGMA table_info(itineraries)")}
        if "meals" not in icols:  # stop kuliner dari Xplore
            c.execute("ALTER TABLE itineraries ADD COLUMN meals TEXT NOT NULL DEFAULT '[]'")
        if "agent_id" not in icols:  # agen pemandu/transportasi yang dipilih pengguna
            c.execute("ALTER TABLE itineraries ADD COLUMN agent_id TEXT")
        if "coverage" in {r[1] for r in c.execute("PRAGMA table_info(agents)")}:
            _migrate_agents_v13(c)
        _migrate_agents_v14(c)
        bcols = {r[1] for r in c.execute("PRAGMA table_info(bookings)")}
        for col, typ in (("final_price", "INTEGER"), ("payment_status", "TEXT NOT NULL DEFAULT 'belum'"),
                         ("paid_amount", "INTEGER NOT NULL DEFAULT 0"), ("payment_note", "TEXT")):
            if col not in bcols:  # pencatatan pembayaran di luar aplikasi
                c.execute(f"ALTER TABLE bookings ADD COLUMN {col} {typ}")
        if c.execute("SELECT COUNT(*) FROM places").fetchone()[0] == 0:
            for p in json.loads(SEED.read_text(encoding="utf-8")):
                insert_place(c, p)
        for email, pw, role, name in ((config.ADMIN_EMAIL, config.ADMIN_PASSWORD, "admin", "Admin Bolang"),
                                      (config.DEMO_EMAIL, config.DEMO_PASSWORD, "user", "Akun Demo")):
            if email and pw and not c.execute("SELECT 1 FROM users WHERE email=?", (email.lower(),)).fetchone():
                c.execute("INSERT INTO users(email,name,password_hash,role,created_at) VALUES(?,?,?,?,?)",
                          (email.lower(), name, security.hash_pw(pw), role, now()))


def insert_place(c, p):
    c.execute(
        "INSERT INTO places(id,name,lat,lon,region_code,category,opening_hours,default_visit_min,outdoor,verified,updated_at,"
        "photo,description) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (p["id"], p["name"], p["lat"], p["lon"], p["region_code"], p["category"],
         json.dumps(p["opening_hours"]) if p.get("opening_hours") is not None else None,
         p["default_visit_min"], int(p["outdoor"]), int(p.get("verified", False)), now(),
         json.dumps(p["photo"]) if p.get("photo") else None, p.get("description")))


def place_dict(r) -> dict:
    d = dict(r)
    d["opening_hours"] = json.loads(d["opening_hours"]) if d["opening_hours"] else None
    d["outdoor"] = bool(d["outdoor"])
    d["verified"] = bool(d["verified"])
    for old in ("promoted", "promo_label"):  # kolom tempat unggulan di database v1.2, tidak dipakai lagi
        d.pop(old, None)
    d["photo"] = json.loads(d["photo"]) if d.get("photo") else None
    return d


def all_places(c) -> dict:
    return {r["id"]: place_dict(r) for r in c.execute("SELECT * FROM places")}

AGENT_V13 = ("id", "name", "whatsapp", "services", "vehicle", "capacity", "price_guide_per_day", "price_transport",
             "created_at", "updated_at")


def _migrate_agents_v13(c):
    """Tabel agen v1.2 (dengan coverage, verified, active, dll.) dibuat ulang hanya dengan field form agen.
    Agen nonaktif ikut dibawa; field baru (kapasitas, harga) diisi admin lewat edit agen."""
    old = {r[1] for r in c.execute("PRAGMA table_info(agents)")}
    c.execute("ALTER TABLE agents RENAME TO agents_v12")
    c.execute(SCHEMA[SCHEMA.index("CREATE TABLE IF NOT EXISTS agents("):SCHEMA.index("CREATE TABLE IF NOT EXISTS agent_leads(")])
    cols = [k for k in AGENT_V13 if k in old]
    c.execute(f"INSERT INTO agents({','.join(cols)}) SELECT {','.join(cols)} FROM agents_v12")
    c.execute("DROP TABLE agents_v12")


def _migrate_agents_v14(c):
    """v1.4: tarif per jam, minimal jam per hari, dan akun pemilik agen. Harga per hari lama dibagi 8 jam,
    dibulatkan ke ribuan terdekat; admin bisa mengoreksinya lewat PATCH /admin/agents/{id}."""
    cols = {r[1] for r in c.execute("PRAGMA table_info(agents)")}
    for col, typ in (("price_guide_per_hour", "INTEGER"), ("price_transport_per_hour", "INTEGER"),
                     ("min_hours", "INTEGER NOT NULL DEFAULT 4"), ("user_id", "INTEGER REFERENCES users(id)")):
        if col not in cols:
            c.execute(f"ALTER TABLE agents ADD COLUMN {col} {typ}")
    c.execute("UPDATE agents SET price_guide_per_hour=CAST(ROUND(price_guide_per_day/8000.0)*1000 AS INTEGER)"
              " WHERE price_guide_per_hour IS NULL AND price_guide_per_day IS NOT NULL")
    c.execute("UPDATE agents SET price_transport_per_hour=CAST(ROUND(price_transport/8000.0)*1000 AS INTEGER)"
              " WHERE price_transport_per_hour IS NULL AND price_transport IS NOT NULL")


def agent_dict(r) -> dict:
    d = dict(r)
    d["services"] = json.loads(d["services"])
    return d
