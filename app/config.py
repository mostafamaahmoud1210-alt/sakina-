import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
IS_VERCEL = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))

DB_PATH = Path(os.getenv("SAKINA_DB_PATH", "/tmp/sakina.db" if IS_VERCEL else str(BASE_DIR / "sakina.db")))
UPLOADS_DIR = Path(os.getenv("SAKINA_UPLOADS_DIR", "/tmp/sakina_uploads" if IS_VERCEL else str(BASE_DIR / "uploads")))
STATIC_DIR = BASE_DIR / "static"

try:
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    (UPLOADS_DIR / "charity").mkdir(parents=True, exist_ok=True)
    (UPLOADS_DIR / "audio").mkdir(parents=True, exist_ok=True)
    (UPLOADS_DIR / "quran").mkdir(parents=True, exist_ok=True)
except OSError:
    pass

# Database: set DATABASE_URL to your Supabase PostgreSQL URI on Vercel/production
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()

# Supabase Storage (recommended on Vercel instead of ephemeral local disk)
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
SUPABASE_STORAGE_BUCKET = os.getenv("SUPABASE_STORAGE_BUCKET", "sakina-uploads").strip()

# Secret key for JWT
SECRET_KEY = os.getenv("SAKINA_SECRET_KEY", "").strip()
if not SECRET_KEY:
    secret_file = BASE_DIR / ".sakina_secret"
    if secret_file.exists():
        SECRET_KEY = secret_file.read_text(encoding="utf-8").strip()
    else:
        SECRET_KEY = secrets.token_urlsafe(48)
        if not IS_VERCEL:
            try:
                secret_file.write_text(SECRET_KEY, encoding="utf-8")
            except OSError:
                pass

JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = 30

# Android TWA / PWABuilder Asset Links JSON string (optional env var)
ASSETLINKS_JSON = os.getenv("ASSETLINKS_JSON", "[]").strip()

# Optional external integration status
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")
VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY", "")
VAPID_PRIVATE_KEY = os.getenv("VAPID_PRIVATE_KEY", "")
SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASS = os.getenv("SMTP_PASS", "")
