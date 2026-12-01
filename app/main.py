import json
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import ASSETLINKS_JSON, STATIC_DIR, UPLOADS_DIR
from app.database import init_db
from app.seed_data import seed_database
from app.routers import (
    admin_router,
    auth_router,
    charity_router,
    content_router,
    prayer_router,
    quran_router,
    user_router,
)

_INITIALIZED = False


def ensure_initialized():
    global _INITIALIZED
    if not _INITIALIZED:
        init_db()
        seed_database()
        _INITIALIZED = True


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_initialized()
    yield


app = FastAPI(
    title="SAKINA | سكينة",
    description="رفيقك إلى الطمأنينة — تطبيق إسلامي رقمي متكامل",
    version="1.0.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def init_guard_middleware(request, call_next):
    ensure_initialized()
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)
app.include_router(prayer_router.router)
app.include_router(quran_router.router)
app.include_router(content_router.router)
app.include_router(user_router.router)
app.include_router(charity_router.router)
app.include_router(admin_router.router)

STATIC_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
if UPLOADS_DIR.exists():
    app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")


@app.get("/api/health")
def health():
    return {"status": "ok", "brand": "سكينة | SAKINA"}


@app.get("/.well-known/assetlinks.json")
def android_assetlinks():
    try:
        data = json.loads(ASSETLINKS_JSON)
    except Exception:
        data = []
    return JSONResponse(content=data)


@app.get("/manifest.json")
def manifest():
    return FileResponse(str(STATIC_DIR / "manifest.json"))


@app.get("/sw.js")
def service_worker():
    return FileResponse(str(STATIC_DIR / "sw.js"), media_type="application/javascript")


@app.get("/")
def serve_home():
    return FileResponse(str(STATIC_DIR / "index.html"))


@app.get("/{full_path:path}")
def spa_fallback(full_path: str):
    if full_path.startswith(("api/", "static/", "uploads/")):
        raise HTTPException(status_code=404, detail="Not found")
    return FileResponse(str(STATIC_DIR / "index.html"))
