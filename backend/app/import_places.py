"""Masukkan tempat dari seed/places.json ke database yang sudah berisi data.

Seed otomatis hanya dimuat saat tabel places masih kosong. Untuk database yang sudah jalan (STB),
jalankan:

    docker compose exec core-service python -m app.import_places            # tambah tempat baru saja
    docker compose exec core-service python -m app.import_places --update   # tambah + timpa data lama

Tanpa --update, tempat yang ID-nya sudah ada tidak disentuh, kecuali foto atau deskripsinya masih kosong:
keduanya diisi dari seed. Dengan --update, semua field dari seed ditimpa; foto hanya diisi kalau masih kosong,
jadi foto yang dipasang admin lewat PATCH tidak hilang.
"""
import json
import sys

from . import db
from .main import PlaceIn

FIELDS = ("name", "description", "lat", "lon", "region_code", "category", "opening_hours", "default_visit_min", "outdoor",
          "verified")


def run(update: bool = False) -> dict:
    places = json.loads(db.SEED.read_text(encoding="utf-8"))
    for p in places:  # validasi dengan aturan yang sama seperti POST /places
        PlaceIn(**{k: v for k, v in p.items() if k != "verified"})
    added = updated = skipped = photos = descs = 0
    db.init()
    with db.conn() as c:
        for p in places:
            exists = c.execute("SELECT photo, description FROM places WHERE id=?", (p["id"],)).fetchone()
            if exists and not exists[0] and p.get("photo"):
                c.execute("UPDATE places SET photo=? WHERE id=?", (json.dumps(p["photo"]), p["id"]))
                photos += 1
            if exists and not exists[1] and p.get("description"):  # deskripsi kosong ikut diisi
                c.execute("UPDATE places SET description=? WHERE id=?", (p["description"], p["id"]))
                descs += 1
            if not exists:
                db.insert_place(c, p)
                added += 1
            elif update:
                for k in FIELDS:
                    v = p.get(k, False if k == "verified" else None)
                    if k == "opening_hours":
                        v = json.dumps(v) if v is not None else None
                    elif k in ("outdoor", "verified"):
                        v = int(bool(v))
                    c.execute(f"UPDATE places SET {k}=? WHERE id=?", (v, p["id"]))
                c.execute("UPDATE places SET updated_at=? WHERE id=?", (db.now(), p["id"]))
                updated += 1
            else:
                skipped += 1
        total = c.execute("SELECT COUNT(*) FROM places").fetchone()[0]
    return {"ditambah": added, "ditimpa": updated, "dilewati": skipped, "foto_diisi": photos, "deskripsi_diisi": descs,
            "total_di_database": total}


if __name__ == "__main__":
    print(run(update="--update" in sys.argv))
