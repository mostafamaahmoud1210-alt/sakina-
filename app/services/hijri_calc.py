import math
from datetime import date, timedelta
from typing import Dict, List, Optional


HIJRI_MONTHS_AR = [
    "",
    "محرم",
    "صفر",
    "ربيع الأول",
    "ربيع الآخر",
    "جمادى الأولى",
    "جمادى الآخرة",
    "رجب",
    "شعبان",
    "رمضان",
    "شوال",
    "ذو القعدة",
    "ذو الحجة",
]

HIJRI_MONTHS_EN = [
    "",
    "Muharram",
    "Safar",
    "Rabi' al-Awwal",
    "Rabi' al-Thani",
    "Jumada al-Ula",
    "Jumada al-Akhirah",
    "Rajab",
    "Sha'ban",
    "Ramadan",
    "Shawwal",
    "Dhu al-Qi'dah",
    "Dhu al-Hijjah",
]

WEEKDAYS_AR = [
    "الإثنين",
    "الثلاثاء",
    "الأربعاء",
    "الخميس",
    "الجمعة",
    "السبت",
    "الأحد",
]


def _gregorian_to_jdn(y: int, m: int, d: int) -> int:
    if m <= 2:
        y -= 1
        m += 12
    a = y // 100
    b = 2 - a + (a // 4)
    return int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + d + b - 1524


def _jdn_to_hijri(jd: int) -> Dict[str, int]:
    # Kuwaiti / Astronomical tabular algorithm closely aligned with civil Hijri calendar
    l = jd - 1948440 + 10632
    n = (l - 1) // 10631
    l = l - 10631 * n + 354
    j = ((10985 - l) // 5316) * ((50 * l) // 17719) + (l // 5670) * ((43 * l) // 15238)
    l = l - ((30 - j) // 15) * ((17719 * j) // 50) - (j // 16) * ((15238 * j) // 43) + 29
    month = (24 * l) // 709
    day = l - (709 * month) // 24
    year = 30 * n + j - 30
    return {"year": year, "month": month, "day": day}


def gregorian_to_hijri(g_date: date, adjustment_days: int = 0) -> Dict:
    adj_date = g_date + timedelta(days=adjustment_days)
    jdn = _gregorian_to_jdn(adj_date.year, adj_date.month, adj_date.day)
    h = _jdn_to_hijri(jdn)
    m = h["month"]
    return {
        "year": h["year"],
        "month": m,
        "day": h["day"],
        "month_name_ar": HIJRI_MONTHS_AR[m] if 1 <= m <= 12 else "",
        "month_name_en": HIJRI_MONTHS_EN[m] if 1 <= m <= 12 else "",
        "formatted_ar": f"{h['day']} {HIJRI_MONTHS_AR[m]} {h['year']} هـ",
        "weekday_ar": WEEKDAYS_AR[g_date.weekday()],
        "is_calculated": True,
        "adjustment_days": adjustment_days,
        "sighting_notice_ar": "تاريخ فلكي محسوب — قد يتقدم أو يتأخر يوماً واحداً تبعاً للرؤية الشرعية المحلية للهلال.",
    }


def get_month_calendar(year: int, month: int, adjustment_days: int = 0, custom_events: Optional[List[Dict]] = None) -> Dict:
    first_day = date(year, month, 1)
    if month == 12:
        next_month = date(year + 1, 1, 1)
    else:
        next_month = date(year, month + 1, 1)
    days_count = (next_month - first_day).days

    events_map = {}
    if custom_events:
        for ev in custom_events:
            events_map.setdefault((ev["hijri_month"], ev["hijri_day"]), []).append(ev)

    days = []
    for i in range(days_count):
        cur = first_day + timedelta(days=i)
        h = gregorian_to_hijri(cur, adjustment_days)
        weekday = cur.weekday()  # 0=Mon, 3=Thu, 4=Fri
        tags = []
        if weekday in (0, 3):
            tags.append({"type": "fasting", "label_ar": "صيام مستحب (الإثنين/الخميس)"})
        if h["day"] in (13, 14, 15) and not (h["month"] == 12 and h["day"] == 13):
            tags.append({"type": "white_days", "label_ar": "الأيام البيض"})
        if weekday == 4:
            tags.append({"type": "friday", "label_ar": "يوم الجمعة"})
        if h["month"] == 9:
            tags.append({"type": "ramadan", "label_ar": "رمضان المبارك"})
            if h["day"] >= 21:
                tags.append({"type": "last_ten", "label_ar": "العشر الأواخر"})

        matched_events = events_map.get((h["month"], h["day"]), [])
        days.append({
            "gregorian": cur.isoformat(),
            "g_day": cur.day,
            "weekday_index": weekday,
            "weekday_ar": WEEKDAYS_AR[weekday],
            "hijri": h,
            "tags": tags,
            "events": matched_events,
        })

    return {
        "year": year,
        "month": month,
        "days": days,
        "first_weekday_index": first_day.weekday(),  # 0=Monday .. 6=Sunday
    }
