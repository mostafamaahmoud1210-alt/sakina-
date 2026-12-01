import httpx
from fastapi import HTTPException
from app.config import (
    SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_STORAGE_BUCKET,
    SUPABASE_URL,
    UPLOADS_DIR,
)


async def save_uploaded_bytes(folder: str, filename: str, content: bytes, content_type: str = "application/octet-stream") -> str:
    """Uploads file to Supabase Storage if configured, otherwise saves to local uploads/ directory."""
    if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY:
        object_path = f"{folder}/{filename}"
        upload_url = f"{SUPABASE_URL}/storage/v1/object/{SUPABASE_STORAGE_BUCKET}/{object_path}"
        headers = {
            "apikey": SUPABASE_SERVICE_ROLE_KEY,
            "Content-Type": content_type,
            "x-upsert": "true",
        }
        if not SUPABASE_SERVICE_ROLE_KEY.startswith("sb_"):
            headers["Authorization"] = f"Bearer {SUPABASE_SERVICE_ROLE_KEY}"
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.post(upload_url, headers=headers, content=content)
        if res.status_code not in (200, 201):
            raise HTTPException(status_code=502, detail=f"تعذر رفع الملف إلى Supabase Storage ({res.status_code})")
        return f"{SUPABASE_URL}/storage/v1/object/public/{SUPABASE_STORAGE_BUCKET}/{object_path}"

    dest = UPLOADS_DIR / folder / filename
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(content)
    return f"/uploads/{folder}/{filename}"
