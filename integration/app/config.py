import os
from datetime import datetime, timedelta, timezone

WIB = timezone(timedelta(hours=7))

# Bolang API (core di STB). Dipakai untuk Katalog Tempat dan untuk meneruskan tempat makan ke itinerary.
CORE_API_URL = os.getenv("CORE_API_URL", "https://bertigasamatitut.stei.fun/api")
CORE_API_KEY = os.getenv("CORE_API_KEY", "")  # opsional: X-API-Key ke core, supaya terhitung sebagai klien sendiri
# Layanan kelompok lain. Kosongkan URL untuk mematikan integrasinya.
KISAH_API_URL = os.getenv("KISAH_API_URL", "https://ciciclaypot.stei.fun/api")
KISAH_API_KEY = os.getenv("KISAH_API_KEY", "")
XPLORE_API_URL = os.getenv("XPLORE_API_URL", "https://bebas.stei.site/api")
XPLORE_API_KEY = os.getenv("XPLORE_API_KEY", "")
RATE_LIMIT = int(os.getenv("RATE_LIMIT", "60"))  # per menit per IP
VERSION = "1.0.0"


def today():
    return datetime.now(WIB).date()
