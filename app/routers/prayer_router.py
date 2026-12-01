from datetime import date, datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Query
from app.config import VAPID_PUBLIC_KEY
from app.database import db_session
from app.services.hijri_calc import get_month_calendar, gregorian_to_hijri
from app.services.prayer_calc import (
    CALCULATION_METHODS,
    CITIES,
    compute_prayer_times,
    get_city_by_id,
)

router = APIRouter(prefix="/api/prayer", tags=["prayer"])


@router.get("/meta")
def prayer_meta():
    return {
        "cities": CITIES,
        "methods": CALCULATION_METHODS,
        "push_capabilities": {
            "browser_notifications_supported": True,
            "vapid_server_push_configured": bool(VAPID_PUBLIC_KEY),
            "vapid_public_key": VAPID_PUBLIC_KEY or None,
            "honest_note_ar": (
                "التنبيهات المحلية تعمل عبر المتصفح و Service Worker أثناء فتح التطبيق أو عمله في الخلفية حسب صلاحيات نظام التشغيل. "
                + ("خادم Web Push مضبوط." if VAPID_PUBLIC_KEY else "إشعارات الخادم عن بُعد (Server Web Push) تتطلب ضبط مفاتيح VAPID في إعدادات الخادم.")
            ),
        },
    }


@router.get("/times")
def get_prayer_times(
    city_id: Optional[str] = Query(default="cairo"),
    lat: Optional[float] = Query(default=None),
    lng: Optional[float] = Query(default=None),
    tz: Optional[float] = Query(default=None),
    method: Optional[str] = Query(default=None),
    asr_juristic: str = Query(default="Standard"),
    hijri_adj: int = Query(default=0, ge=-2, le=2),
    target_date: Optional[str] = Query(default=None),
):
    if target_date:
        try:
            d = date.fromisoformat(target_date)
        except ValueError:
            d = date.today()
    else:
        d = date.today()

    city = get_city_by_id(city_id or "cairo") or CITIES[0]
    use_lat = lat if lat is not None else city["lat"]
    use_lng = lng if lng is not None else city["lng"]
    use_tz = tz if tz is not None else city["tz"]
    use_method = method or city["method"]

    hijri = gregorian_to_hijri(d, hijri_adj)
    is_ramadan = hijri["month"] == 9
    times = compute_prayer_times(d, use_lat, use_lng, use_tz, use_method, asr_juristic, is_ramadan)

    return {
        "date": d.isoformat(),
        "hijri": hijri,
        "location": {
            "city_id": city["id"] if lat is None else "custom",
            "name_ar": city["name_ar"] if lat is None else "موقع مخصص (GPS)",
            "country_ar": city["country_ar"] if lat is None else "",
            "lat": use_lat,
            "lng": use_lng,
            "tz": use_tz,
        },
        "method": use_method,
        "asr_juristic": asr_juristic,
        "times": times,
    }


@router.get("/monthly")
def get_monthly_prayer_times(
    year: int = Query(default=date.today().year),
    month: int = Query(default=date.today().month, ge=1, le=12),
    city_id: str = Query(default="cairo"),
    lat: Optional[float] = Query(default=None),
    lng: Optional[float] = Query(default=None),
    tz: Optional[float] = Query(default=None),
    method: Optional[str] = Query(default=None),
    asr_juristic: str = Query(default="Standard"),
    hijri_adj: int = Query(default=0, ge=-2, le=2),
):
    city = get_city_by_id(city_id) or CITIES[0]
    use_lat = lat if lat is not None else city["lat"]
    use_lng = lng if lng is not None else city["lng"]
    use_tz = tz if tz is not None else city["tz"]
    use_method = method or city["method"]

    first = date(year, month, 1)
    nxt = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
    days = (nxt - first).days

    rows = []
    for i in range(days):
        cur = first + timedelta(days=i)
        hijri = gregorian_to_hijri(cur, hijri_adj)
        t = compute_prayer_times(cur, use_lat, use_lng, use_tz, use_method, asr_juristic, hijri["month"] == 9)
        rows.append({
            "date": cur.isoformat(),
            "day": cur.day,
            "hijri_formatted": hijri["formatted_ar"],
            "hijri_day": hijri["day"],
            "hijri_month": hijri["month"],
            "weekday_ar": hijri["weekday_ar"],
            "times": t,
        })

    return {"year": year, "month": month, "city": city, "method": use_method, "days": rows}


@router.get("/calendar")
def get_hijri_calendar(
    year: int = Query(default=date.today().year),
    month: int = Query(default=date.today().month, ge=1, le=12),
    hijri_adj: int = Query(default=0, ge=-2, le=2),
):
    with db_session() as conn:
        events = [dict(r) for r in conn.execute("SELECT * FROM calendar_events WHERE status = 'published'").fetchall()]
    return get_month_calendar(year, month, hijri_adj, events)
