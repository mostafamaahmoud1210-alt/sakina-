from datetime import date
import json
import secrets
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel
from app.auth import require_roles
from app.database import db_session
from app.services.storage import save_uploaded_bytes

router = APIRouter(prefix="/api/admin", tags=["admin"])

ADMIN_ANY = require_roles(["super_admin", "content_editor", "moderator"])
CONTENT_MANAGE = require_roles(["super_admin", "content_editor"])
MODERATION_MANAGE = require_roles(["super_admin", "moderator"])
SUPER_ONLY = require_roles(["super_admin"])

MANAGED_TABLES = {
    "adhkar": {"cols": ["category", "category_ar", "title_ar", "text_ar", "repeat_count", "source_ar", "virtue_ar", "audio_url", "status", "sort_order"]},
    "duas": {"cols": ["category", "category_ar", "title_ar", "text_ar", "source_ar", "explanation_ar", "is_quranic", "is_prophetic", "status"]},
    "hadiths": {"cols": ["category", "category_ar", "text_ar", "narrator_ar", "source_ar", "hadith_number", "grading_ar", "explanation_ar", "lesson_ar", "status"]},
    "sunnahs": {"cols": ["title_ar", "explanation_ar", "practical_ar", "evidence_ar", "reference_ar", "category_ar", "status"]},
    "allah_names": {"cols": ["name_ar", "transliteration", "meaning_ar", "explanation_ar", "reference_ar", "dua_ar", "reflection_ar", "status"]},
    "stories": {"cols": ["category", "category_ar", "title_ar", "summary_ar", "content_ar", "reading_minutes", "reference_ar", "lesson_ar", "related_verses_ar", "audio_url", "status"]},
    "good_deeds": {"cols": ["title_ar", "description_ar", "encouragement_ar", "category_ar", "status"]},
    "reciters": {"cols": ["slug", "name_ar", "name_en", "style_ar", "country_ar", "bio_ar", "server_url", "verse_audio_base", "source_license_note", "download_permitted", "status", "sort_order"]},
    "calendar_events": {"cols": ["hijri_month", "hijri_day", "title_ar", "description_ar", "event_type", "status"]},
    "ramadan_days": {"pk": "day_number", "cols": ["day_number", "title_ar", "verse_ar", "verse_ref_ar", "hadith_ar", "hadith_ref_ar", "dua_ar", "dua_note_ar", "dhikr_ar", "good_deed_ar", "sunnah_ar", "status"]},
}


class ContentItemBody(BaseModel):
    fields: Dict[str, Any]


class ReportUpdateBody(BaseModel):
    status: str
    reviewer_note: str = ""


class UserRoleUpdateBody(BaseModel):
    role: Optional[str] = None
    is_active: Optional[int] = None


class BroadcastBody(BaseModel):
    title_ar: str
    body_ar: str
    category: str = "announcement"
    status: str = "published"


class SettingsBody(BaseModel):
    settings: Dict[str, Any]


@router.get("/overview")
def admin_overview(user: dict = Depends(ADMIN_ANY)):
    today_str = date.today().isoformat()
    with db_session() as conn:
        stats = {
            "users": conn.execute("SELECT COUNT(*) FROM users").fetchone()[0],
            "adhkar": conn.execute("SELECT COUNT(*) FROM adhkar").fetchone()[0],
            "duas": conn.execute("SELECT COUNT(*) FROM duas").fetchone()[0],
            "hadiths": conn.execute("SELECT COUNT(*) FROM hadiths").fetchone()[0],
            "sunnahs": conn.execute("SELECT COUNT(*) FROM sunnahs").fetchone()[0],
            "stories": conn.execute("SELECT COUNT(*) FROM stories").fetchone()[0],
            "reciters": conn.execute("SELECT COUNT(*) FROM reciters").fetchone()[0],
            "charity_pages": conn.execute("SELECT COUNT(*) FROM charity_pages WHERE status != 'deleted'").fetchone()[0],
            "pending_reports": conn.execute("SELECT COUNT(*) FROM content_reports WHERE status = 'pending'").fetchone()[0],
            "cached_ayahs": conn.execute("SELECT COUNT(*) FROM quran_ayahs").fetchone()[0],
        }
        analytics = {
            "unique_visitors": conn.execute("SELECT COUNT(DISTINCT visitor_id) FROM analytics_events").fetchone()[0],
            "total_visits": conn.execute("SELECT COUNT(*) FROM analytics_events WHERE event_type = 'visit'").fetchone()[0],
            "total_pageviews": conn.execute("SELECT COUNT(*) FROM analytics_events WHERE event_type IN ('visit', 'pageview')").fetchone()[0],
            "today_visitors": conn.execute("SELECT COUNT(DISTINCT visitor_id) FROM analytics_events WHERE created_date = ?", (today_str,)).fetchone()[0],
            "today_visits": conn.execute("SELECT COUNT(*) FROM analytics_events WHERE event_type = 'visit' AND created_date = ?", (today_str,)).fetchone()[0],
            "app_installs": conn.execute("SELECT COUNT(DISTINCT visitor_id) FROM analytics_events WHERE event_type = 'app_installed'").fetchone()[0],
            "install_clicks": conn.execute("SELECT COUNT(*) FROM analytics_events WHERE event_type = 'install_click'").fetchone()[0],
            "standalone_users": conn.execute("SELECT COUNT(DISTINCT visitor_id) FROM analytics_events WHERE device_type = 'standalone'").fetchone()[0],
            "mobile_visitors": conn.execute("SELECT COUNT(DISTINCT visitor_id) FROM analytics_events WHERE device_type IN ('mobile', 'standalone')").fetchone()[0],
            "desktop_visitors": conn.execute("SELECT COUNT(DISTINCT visitor_id) FROM analytics_events WHERE device_type = 'desktop'").fetchone()[0],
            "top_routes": [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT route_name, COUNT(*) AS views, COUNT(DISTINCT visitor_id) AS unique_users
                    FROM analytics_events
                    WHERE event_type IN ('visit', 'pageview')
                    GROUP BY route_name
                    ORDER BY views DESC
                    LIMIT 10
                    """
                ).fetchall()
            ],
            "daily_trend": [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT created_date,
                           COUNT(DISTINCT visitor_id) AS unique_visitors,
                           SUM(CASE WHEN event_type = 'visit' THEN 1 ELSE 0 END) AS visits
                    FROM analytics_events
                    GROUP BY created_date
                    ORDER BY created_date DESC
                    LIMIT 7
                    """
                ).fetchall()
            ],
        }
    return {"stats": stats, "analytics": analytics, "admin_role": user["role"]}


@router.get("/content/{table_name}")
def admin_list_content(
    table_name: str,
    q: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    user: dict = Depends(CONTENT_MANAGE),
):
    if table_name not in MANAGED_TABLES:
        raise HTTPException(status_code=404, detail="نوع المحتوى غير مدعوم")
    pk = MANAGED_TABLES[table_name].get("pk", "id")
    with db_session() as conn:
        sql = f"SELECT * FROM {table_name} WHERE 1=1"
        params = []
        if status and status != "all":
            sql += " AND status = ?"
            params.append(status)
        sql += f" ORDER BY {pk} ASC"
        rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
    if q:
        ql = q.strip().lower()
        rows = [r for r in rows if any(ql in str(v).lower() for v in r.values())]
    return {"items": rows, "pk": pk, "columns": MANAGED_TABLES[table_name]["cols"]}


@router.post("/content/{table_name}")
def admin_create_content(table_name: str, body: ContentItemBody, user: dict = Depends(CONTENT_MANAGE)):
    if table_name not in MANAGED_TABLES:
        raise HTTPException(status_code=404, detail="نوع المحتوى غير مدعوم")
    allowed = MANAGED_TABLES[table_name]["cols"]
    cols = [c for c in allowed if c in body.fields]
    if not cols:
        raise HTTPException(status_code=400, detail="لا توجد حقول صالحة")
    placeholders = ", ".join("?" for _ in cols)
    values = [body.fields[c] for c in cols]
    pk = MANAGED_TABLES[table_name].get("pk", "id")
    with db_session() as conn:
        cur = conn.execute(f"INSERT INTO {table_name} ({', '.join(cols)}) VALUES ({placeholders})", values)
        row_id = body.fields.get(pk) if pk != "id" else cur.lastrowid
        row = dict(conn.execute(f"SELECT * FROM {table_name} WHERE {pk} = ?", (row_id,)).fetchone())
    return {"item": row}


@router.put("/content/{table_name}/{item_id}")
def admin_update_content(table_name: str, item_id: int, body: ContentItemBody, user: dict = Depends(CONTENT_MANAGE)):
    if table_name not in MANAGED_TABLES:
        raise HTTPException(status_code=404, detail="نوع المحتوى غير مدعوم")
    allowed = MANAGED_TABLES[table_name]["cols"]
    pk = MANAGED_TABLES[table_name].get("pk", "id")
    cols = [c for c in allowed if c in body.fields and c != pk]
    if not cols:
        raise HTTPException(status_code=400, detail="لا توجد حقول للتحديث")
    sets = ", ".join(f"{c} = ?" for c in cols)
    values = [body.fields[c] for c in cols] + [item_id]
    with db_session() as conn:
        conn.execute(f"UPDATE {table_name} SET {sets} WHERE {pk} = ?", values)
        row = conn.execute(f"SELECT * FROM {table_name} WHERE {pk} = ?", (item_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="العنصر غير موجود")
    return {"item": dict(row)}


@router.delete("/content/{table_name}/{item_id}")
def admin_delete_content(table_name: str, item_id: int, user: dict = Depends(CONTENT_MANAGE)):
    if table_name not in MANAGED_TABLES:
        raise HTTPException(status_code=404, detail="نوع المحتوى غير مدعوم")
    pk = MANAGED_TABLES[table_name].get("pk", "id")
    with db_session() as conn:
        conn.execute(f"DELETE FROM {table_name} WHERE {pk} = ?", (item_id,))
    return {"deleted": True}


@router.get("/reports")
def admin_list_reports(user: dict = Depends(MODERATION_MANAGE)):
    with db_session() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM content_reports ORDER BY id DESC").fetchall()]
    return {"reports": rows}


@router.put("/reports/{report_id}")
def admin_update_report(report_id: int, body: ReportUpdateBody, user: dict = Depends(MODERATION_MANAGE)):
    with db_session() as conn:
        conn.execute(
            "UPDATE content_reports SET status = ?, reviewer_note = ?, updated_at = datetime('now') WHERE id = ?",
            (body.status, body.reviewer_note, report_id),
        )
    return {"ok": True}


@router.get("/charity-pages")
def admin_list_charity_pages(user: dict = Depends(MODERATION_MANAGE)):
    with db_session() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM charity_pages WHERE status != 'deleted' ORDER BY id DESC").fetchall()]
    return {"pages": rows}


@router.put("/charity-pages/{page_id}/status")
def admin_charity_status(page_id: int, status: str = Query(...), user: dict = Depends(MODERATION_MANAGE)):
    if status not in ("published", "hidden", "deleted"):
        raise HTTPException(status_code=400, detail="حالة غير صالحة")
    with db_session() as conn:
        conn.execute("UPDATE charity_pages SET status = ?, updated_at = datetime('now') WHERE id = ?", (status, page_id))
    return {"ok": True}


@router.get("/users")
def admin_list_users(user: dict = Depends(SUPER_ONLY)):
    with db_session() as conn:
        rows = [
            dict(r)
            for r in conn.execute("SELECT id, name, email, role, is_active, created_at FROM users ORDER BY id ASC").fetchall()
        ]
    return {"users": rows}


@router.put("/users/{target_id}")
def admin_update_user(target_id: int, body: UserRoleUpdateBody, user: dict = Depends(SUPER_ONLY)):
    if target_id == user["id"] and (body.is_active == 0 or (body.role and body.role != "super_admin")):
        raise HTTPException(status_code=400, detail="لا يمكنك تعطيل حسابك أو إزالة صلاحية المدير العام عن نفسك")
    with db_session() as conn:
        if body.role is not None:
            if body.role not in ("super_admin", "content_editor", "moderator", "user"):
                raise HTTPException(status_code=400, detail="دور غير صالح")
            conn.execute("UPDATE users SET role = ?, updated_at = datetime('now') WHERE id = ?", (body.role, target_id))
        if body.is_active is not None:
            conn.execute("UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?", (body.is_active, target_id))
    return {"ok": True}


@router.get("/settings")
def admin_get_settings(user: dict = Depends(ADMIN_ANY)):
    with db_session() as conn:
        rows = conn.execute("SELECT key, value_json FROM site_settings").fetchall()
    return {"settings": {r["key"]: json.loads(r["value_json"]) for r in rows}}


@router.put("/settings")
def admin_save_settings(body: SettingsBody, user: dict = Depends(SUPER_ONLY)):
    with db_session() as conn:
        for k, v in body.settings.items():
            conn.execute(
                """
                INSERT INTO site_settings (key, value_json, updated_at)
                VALUES (?, ?, datetime('now'))
                ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
                """,
                (k, json.dumps(v, ensure_ascii=False)),
            )
    return {"ok": True}


@router.post("/notifications")
def admin_create_broadcast(body: BroadcastBody, user: dict = Depends(CONTENT_MANAGE)):
    with db_session() as conn:
        cur = conn.execute(
            "INSERT INTO notifications_log (title_ar, body_ar, category, status) VALUES (?, ?, ?, ?)",
            (body.title_ar, body.body_ar, body.category, body.status),
        )
        row = dict(conn.execute("SELECT * FROM notifications_log WHERE id = ?", (cur.lastrowid,)).fetchone())
    return {"notification": row}


@router.post("/upload-asset")
async def admin_upload_asset(file: UploadFile = File(...), user: dict = Depends(CONTENT_MANAGE)):
    ext = (file.filename or "").rsplit(".", 1)[-1].lower()
    if ext not in ("mp3", "m4a", "ogg", "wav", "json", "jpg", "jpeg", "png", "webp"):
        raise HTTPException(status_code=400, detail="نوع الملف غير مدعوم")
    folder = "audio" if ext in ("mp3", "m4a", "ogg", "wav") else ("quran" if ext == "json" else "charity")
    content = await file.read()
    filename = f"asset_{secrets.token_hex(6)}.{ext}"
    url = await save_uploaded_bytes(folder, filename, content, file.content_type or "application/octet-stream")
    return {"url": url, "filename": filename}
