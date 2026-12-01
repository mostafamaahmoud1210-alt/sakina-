from datetime import date
import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from app.auth import get_current_user_optional
from app.database import db_session
from app.services.hijri_calc import gregorian_to_hijri

router = APIRouter(prefix="/api/content", tags=["content"])


class ReportBody(BaseModel):
    content_type: str = Field(min_length=2, max_length=50)
    content_id: str = Field(min_length=1, max_length=80)
    reason: str = Field(min_length=3, max_length=120)
    details: str = Field(default="", max_length=1000)


@router.get("/daily")
def get_daily_bundle(hijri_adj: int = Query(default=0, ge=-2, le=2)):
    today = date.today()
    day_seed = today.toordinal()
    hijri = gregorian_to_hijri(today, hijri_adj)
    with db_session() as conn:
        duas = [dict(r) for r in conn.execute("SELECT * FROM duas WHERE status = 'published' ORDER BY id").fetchall()]
        hadiths = [dict(r) for r in conn.execute("SELECT * FROM hadiths WHERE status = 'published' ORDER BY id").fetchall()]
        sunnahs = [dict(r) for r in conn.execute("SELECT * FROM sunnahs WHERE status = 'published' ORDER BY id").fetchall()]
        names = [dict(r) for r in conn.execute("SELECT * FROM allah_names WHERE status = 'published' ORDER BY id").fetchall()]
        deeds = [dict(r) for r in conn.execute("SELECT * FROM good_deeds WHERE status = 'published' ORDER BY id").fetchall()]
        settings_rows = conn.execute("SELECT key, value_json FROM site_settings").fetchall()
        settings = {r["key"]: json.loads(r["value_json"]) for r in settings_rows}

    return {
        "date": today.isoformat(),
        "hijri": hijri,
        "is_friday": today.weekday() == 4,
        "is_ramadan": hijri["month"] == 9 or bool(settings.get("ramadan_preview_enabled", False)),
        "ramadan_actual_month": hijri["month"] == 9,
        "daily_dua": duas[day_seed % len(duas)] if duas else None,
        "daily_hadith": hadiths[day_seed % len(hadiths)] if hadiths else None,
        "daily_sunnah": sunnahs[day_seed % len(sunnahs)] if sunnahs else None,
        "daily_name": names[day_seed % len(names)] if names else None,
        "daily_deed": deeds[day_seed % len(deeds)] if deeds else None,
        "spiritual_recommendation": {
            "label_ar": "توصية اليوم الروحانية (تأمل عام)",
            "text_ar": "خصّص دقائق هادئة قبل الغروب للاستغفار والدعاء، وجدّد نيتك في كل عمل تقوم به اليوم.",
        },
        "site_settings": settings,
    }


@router.get("/adhkar")
def list_adhkar(category: Optional[str] = Query(default=None), q: Optional[str] = Query(default=None)):
    with db_session() as conn:
        sql = "SELECT * FROM adhkar WHERE status = 'published'"
        params = []
        if category and category != "all":
            sql += " AND category = ?"
            params.append(category)
        if q:
            sql += " AND (title_ar LIKE ? OR text_ar LIKE ? OR source_ar LIKE ?)"
            like = f"%{q.strip()}%"
            params.extend([like, like, like])
        sql += " ORDER BY category, sort_order, id"
        rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
    return {"items": rows}


@router.get("/duas")
def list_duas(category: Optional[str] = Query(default=None), q: Optional[str] = Query(default=None)):
    with db_session() as conn:
        sql = "SELECT * FROM duas WHERE status = 'published'"
        params = []
        if category and category != "all":
            sql += " AND category = ?"
            params.append(category)
        if q:
            sql += " AND (title_ar LIKE ? OR text_ar LIKE ? OR source_ar LIKE ?)"
            like = f"%{q.strip()}%"
            params.extend([like, like, like])
        sql += " ORDER BY id ASC"
        rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
    return {"items": rows}


@router.get("/hadiths")
def list_hadiths(category: Optional[str] = Query(default=None), q: Optional[str] = Query(default=None)):
    with db_session() as conn:
        sql = "SELECT * FROM hadiths WHERE status = 'published'"
        params = []
        if category and category != "all":
            sql += " AND category = ?"
            params.append(category)
        if q:
            sql += " AND (text_ar LIKE ? OR narrator_ar LIKE ? OR source_ar LIKE ? OR explanation_ar LIKE ?)"
            like = f"%{q.strip()}%"
            params.extend([like, like, like, like])
        sql += " ORDER BY id ASC"
        rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
    return {"items": rows}


@router.get("/sunnahs")
def list_sunnahs(q: Optional[str] = Query(default=None)):
    with db_session() as conn:
        sql = "SELECT * FROM sunnahs WHERE status = 'published'"
        params = []
        if q:
            sql += " AND (title_ar LIKE ? OR explanation_ar LIKE ? OR practical_ar LIKE ?)"
            like = f"%{q.strip()}%"
            params.extend([like, like, like])
        sql += " ORDER BY id ASC"
        rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
    return {"items": rows}


@router.get("/allah-names")
def list_allah_names(q: Optional[str] = Query(default=None)):
    with db_session() as conn:
        sql = "SELECT * FROM allah_names WHERE status = 'published'"
        params = []
        if q:
            sql += " AND (name_ar LIKE ? OR meaning_ar LIKE ? OR explanation_ar LIKE ?)"
            like = f"%{q.strip()}%"
            params.extend([like, like, like])
        sql += " ORDER BY id ASC"
        rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
    return {"items": rows}


@router.get("/stories")
def list_stories(category: Optional[str] = Query(default=None), q: Optional[str] = Query(default=None)):
    with db_session() as conn:
        sql = "SELECT * FROM stories WHERE status = 'published'"
        params = []
        if category and category != "all":
            sql += " AND category = ?"
            params.append(category)
        if q:
            sql += " AND (title_ar LIKE ? OR summary_ar LIKE ? OR content_ar LIKE ?)"
            like = f"%{q.strip()}%"
            params.extend([like, like, like])
        sql += " ORDER BY id ASC"
        rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
    return {"items": rows}


@router.get("/good-deeds")
def list_good_deeds():
    with db_session() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM good_deeds WHERE status = 'published' ORDER BY id").fetchall()]
    return {"items": rows}


@router.get("/ramadan")
def list_ramadan_days(month_length: int = Query(default=30, ge=29, le=30)):
    with db_session() as conn:
        rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM ramadan_days WHERE status = 'published' AND day_number <= ? ORDER BY day_number ASC",
                (month_length,),
            ).fetchall()
        ]
    return {"days": rows, "month_length": month_length}


@router.get("/notifications")
def list_public_notifications():
    with db_session() as conn:
        rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM notifications_log WHERE status = 'published' ORDER BY id DESC LIMIT 30"
            ).fetchall()
        ]
    return {"items": rows}


@router.post("/report")
def submit_content_report(body: ReportBody, user: Optional[dict] = Depends(get_current_user_optional)):
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO content_reports (reporter_user_id, content_type, content_id, reason, details)
            VALUES (?, ?, ?, ?, ?)
            """,
            (user["id"] if user else None, body.content_type, body.content_id, body.reason, body.details),
        )
    return {"message": "جزاك الله خيراً، تم استلام البلاغ وسيراجعه فريق التدقيق الشرعي والإدارة."}
