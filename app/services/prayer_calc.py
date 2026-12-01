import math
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple


# Astronomical PrayTimes calculation engine (based on USNO & PrayTimes equations)
# Methods:
# - Egypt: Egyptian General Authority of Survey (Fajr 19.5°, Isha 17.5°)
# - Makkah: Umm al-Qura University, Makkah (Fajr 18.5°, Isha 90 min after Maghrib, 120 in Ramadan)
# - MWL: Muslim World League (Fajr 18°, Isha 17°)
# - ISNA: Islamic Society of North America (Fajr 15°, Isha 15°)
# - Karachi: University of Islamic Sciences, Karachi (Fajr 18°, Isha 18°)

CALCULATION_METHODS = {
    "Egypt": {"name_ar": "الهيئة المصرية العامة للمساحة", "name_en": "Egyptian General Authority of Survey", "fajr": 19.5, "isha": 17.5, "isha_min": None},
    "Makkah": {"name_ar": "أم القرى - مكة المكرمة", "name_en": "Umm Al-Qura University, Makkah", "fajr": 18.5, "isha": None, "isha_min": 90},
    "MWL": {"name_ar": "رابطة العالم الإسلامي", "name_en": "Muslim World League", "fajr": 18.0, "isha": 17.0, "isha_min": None},
    "ISNA": {"name_ar": "الجمعية الإسلامية لأمريكا الشمالية (ISNA)", "name_en": "ISNA", "fajr": 15.0, "isha": 15.0, "isha_min": None},
    "Karachi": {"name_ar": "جامعة العلوم الإسلامية بكراتشي", "name_en": "University of Islamic Sciences, Karachi", "fajr": 18.0, "isha": 18.0, "isha_min": None},
}

CITIES: List[Dict] = [
    # Egyptian Cities
    {"id": "cairo", "name_ar": "القاهرة", "name_en": "Cairo", "country_ar": "مصر", "lat": 30.0444, "lng": 31.2357, "tz": 2.0, "method": "Egypt"},
    {"id": "alexandria", "name_ar": "الإسكندرية", "name_en": "Alexandria", "country_ar": "مصر", "lat": 31.2001, "lng": 29.9187, "tz": 2.0, "method": "Egypt"},
    {"id": "giza", "name_ar": "الجيزة", "name_en": "Giza", "country_ar": "مصر", "lat": 30.0131, "lng": 31.2089, "tz": 2.0, "method": "Egypt"},
    {"id": "mansoura", "name_ar": "المنصورة", "name_en": "Mansoura", "country_ar": "مصر", "lat": 31.0409, "lng": 31.3785, "tz": 2.0, "method": "Egypt"},
    {"id": "tanta", "name_ar": "طنطا", "name_en": "Tanta", "country_ar": "مصر", "lat": 30.7865, "lng": 31.0004, "tz": 2.0, "method": "Egypt"},
    {"id": "zagazig", "name_ar": "الزقازيق", "name_en": "Zagazig", "country_ar": "مصر", "lat": 30.5877, "lng": 31.5020, "tz": 2.0, "method": "Egypt"},
    {"id": "ismailia", "name_ar": "الإسماعيلية", "name_en": "Ismailia", "country_ar": "مصر", "lat": 30.5965, "lng": 32.2715, "tz": 2.0, "method": "Egypt"},
    {"id": "port_said", "name_ar": "بورسعيد", "name_en": "Port Said", "country_ar": "مصر", "lat": 31.2653, "lng": 32.3019, "tz": 2.0, "method": "Egypt"},
    {"id": "suez", "name_ar": "السويس", "name_en": "Suez", "country_ar": "مصر", "lat": 29.9668, "lng": 32.5498, "tz": 2.0, "method": "Egypt"},
    {"id": "damietta", "name_ar": "دمياط", "name_en": "Damietta", "country_ar": "مصر", "lat": 31.4175, "lng": 31.8144, "tz": 2.0, "method": "Egypt"},
    {"id": "fayoum", "name_ar": "الفيوم", "name_en": "Fayoum", "country_ar": "مصر", "lat": 29.3084, "lng": 30.8428, "tz": 2.0, "method": "Egypt"},
    {"id": "minya", "name_ar": "المنيا", "name_en": "Minya", "country_ar": "مصر", "lat": 28.1099, "lng": 30.7503, "tz": 2.0, "method": "Egypt"},
    {"id": "asyut", "name_ar": "أسيوط", "name_en": "Asyut", "country_ar": "مصر", "lat": 27.1809, "lng": 31.1837, "tz": 2.0, "method": "Egypt"},
    {"id": "sohag", "name_ar": "سوهاج", "name_en": "Sohag", "country_ar": "مصر", "lat": 26.5569, "lng": 31.6948, "tz": 2.0, "method": "Egypt"},
    {"id": "qena", "name_ar": "قنا", "name_en": "Qena", "country_ar": "مصر", "lat": 26.1551, "lng": 32.7160, "tz": 2.0, "method": "Egypt"},
    {"id": "luxor", "name_ar": "الأقصر", "name_en": "Luxor", "country_ar": "مصر", "lat": 25.6872, "lng": 32.6396, "tz": 2.0, "method": "Egypt"},
    {"id": "aswan", "name_ar": "أسوان", "name_en": "Aswan", "country_ar": "مصر", "lat": 24.0889, "lng": 32.8998, "tz": 2.0, "method": "Egypt"},
    {"id": "hurghada", "name_ar": "الغردقة", "name_en": "Hurghada", "country_ar": "مصر", "lat": 27.2579, "lng": 33.8116, "tz": 2.0, "method": "Egypt"},
    {"id": "sharm", "name_ar": "شرم الشيخ", "name_en": "Sharm El Sheikh", "country_ar": "مصر", "lat": 27.9158, "lng": 34.3299, "tz": 2.0, "method": "Egypt"},
    {"id": "matrouh", "name_ar": "مرسى مطروح", "name_en": "Marsa Matrouh", "country_ar": "مصر", "lat": 31.3543, "lng": 27.2373, "tz": 2.0, "method": "Egypt"},
    # Arab & International Cities
    {"id": "makkah", "name_ar": "مكة المكرمة", "name_en": "Makkah", "country_ar": "السعودية", "lat": 21.3891, "lng": 39.8579, "tz": 3.0, "method": "Makkah"},
    {"id": "madinah", "name_ar": "المدينة المنورة", "name_en": "Madinah", "country_ar": "السعودية", "lat": 24.5247, "lng": 39.5692, "tz": 3.0, "method": "Makkah"},
    {"id": "riyadh", "name_ar": "الرياض", "name_en": "Riyadh", "country_ar": "السعودية", "lat": 24.7136, "lng": 46.6753, "tz": 3.0, "method": "Makkah"},
    {"id": "jeddah", "name_ar": "جدة", "name_en": "Jeddah", "country_ar": "السعودية", "lat": 21.4858, "lng": 39.1925, "tz": 3.0, "method": "Makkah"},
    {"id": "dubai", "name_ar": "دبي", "name_en": "Dubai", "country_ar": "الإمارات", "lat": 25.2048, "lng": 55.2708, "tz": 4.0, "method": "Makkah"},
    {"id": "abudhabi", "name_ar": "أبو ظبي", "name_en": "Abu Dhabi", "country_ar": "الإمارات", "lat": 24.4539, "lng": 54.3773, "tz": 4.0, "method": "Makkah"},
    {"id": "doha", "name_ar": "الدوحة", "name_en": "Doha", "country_ar": "قطر", "lat": 25.2854, "lng": 51.5310, "tz": 3.0, "method": "Makkah"},
    {"id": "kuwait", "name_ar": "مدينة الكويت", "name_en": "Kuwait City", "country_ar": "الكويت", "lat": 29.3759, "lng": 47.9774, "tz": 3.0, "method": "Makkah"},
    {"id": "amman", "name_ar": "عمّان", "name_en": "Amman", "country_ar": "الأردن", "lat": 31.9454, "lng": 35.9284, "tz": 3.0, "method": "MWL"},
    {"id": "jerusalem", "name_ar": "القدس الشريف", "name_en": "Jerusalem", "country_ar": "فلسطين", "lat": 31.7683, "lng": 35.2137, "tz": 2.0, "method": "Egypt"},
    {"id": "casablanca", "name_ar": "الدار البيضاء", "name_en": "Casablanca", "country_ar": "المغرب", "lat": 33.5731, "lng": -7.5898, "tz": 1.0, "method": "MWL"},
    {"id": "istanbul", "name_ar": "إسطنبول", "name_en": "Istanbul", "country_ar": "تركيا", "lat": 41.0082, "lng": 28.9784, "tz": 3.0, "method": "MWL"},
    {"id": "london", "name_ar": "لندن", "name_en": "London", "country_ar": "المملكة المتحدة", "lat": 51.5074, "lng": -0.1278, "tz": 0.0, "method": "MWL"},
    {"id": "newyork", "name_ar": "نيويورك", "name_en": "New York", "country_ar": "الولايات المتحدة", "lat": 40.7128, "lng": -74.0060, "tz": -5.0, "method": "ISNA"},
]


def _dtr(d: float) -> float:
    return d * math.pi / 180.0


def _rtd(r: float) -> float:
    return r * 180.0 / math.pi


def _sin(d: float) -> float:
    return math.sin(_dtr(d))


def _cos(d: float) -> float:
    return math.cos(_dtr(d))


def _tan(d: float) -> float:
    return math.tan(_dtr(d))


def _arcsin(x: float) -> float:
    return _rtd(math.asin(max(-1.0, min(1.0, x))))


def _arccos(x: float) -> float:
    return _rtd(math.acos(max(-1.0, min(1.0, x))))


def _arctan2(y: float, x: float) -> float:
    return _rtd(math.atan2(y, x))


def _arccot(x: float) -> float:
    return _rtd(math.atan(1.0 / x))


def _fix_angle(a: float) -> float:
    return a - 360.0 * math.floor(a / 360.0)


def _fix_hour(h: float) -> float:
    return h - 24.0 * math.floor(h / 24.0)


def _julian_day(year: int, month: int, day: int) -> float:
    if month <= 2:
        year -= 1
        month += 12
    A = math.floor(year / 100.0)
    B = 2 - A + math.floor(A / 4.0)
    return math.floor(365.25 * (year + 4716)) + math.floor(30.6001 * (month + 1)) + day + B - 1524.5


def _sun_position(jd: float) -> Tuple[float, float]:
    D = jd - 2451545.0
    g = _fix_angle(357.529 + 0.98560028 * D)
    q = _fix_angle(280.459 + 0.98564736 * D)
    L = _fix_angle(q + 1.915 * _sin(g) + 0.020 * _sin(2 * g))
    e = 23.439 - 0.00000036 * D
    RA = _arctan2(_cos(e) * _sin(L), _cos(L)) / 15.0
    eqt = q / 15.0 - _fix_hour(RA)
    decl = _arcsin(_sin(e) * _sin(L))
    return decl, eqt


def _mid_day(jd: float, t: float) -> float:
    _, eqt = _sun_position(jd + t)
    return _fix_hour(12.0 - eqt)


def _sun_angle_time(jd: float, lat: float, angle: float, t: float, direction: str) -> float:
    decl, _ = _sun_position(jd + t)
    noon = _mid_day(jd, t)
    cos_val = (-_sin(angle) - _sin(decl) * _sin(lat)) / (_cos(decl) * _cos(lat))
    if cos_val < -1.0 or cos_val > 1.0:
        # High latitude fallback (NightMiddle approximation)
        return noon - 4.0 if direction == "ccw" else noon + 4.0
    T = _arccos(cos_val) / 15.0
    return noon + (-T if direction == "ccw" else T)


def _asr_time(jd: float, lat: float, factor: int, t: float) -> float:
    decl, _ = _sun_position(jd + t)
    angle = -_arccot(factor + _tan(abs(lat - decl)))
    return _sun_angle_time(jd, lat, angle, t, "cw")


def _format_hour(hours: float) -> str:
    hours = _fix_hour(hours + 0.5 / 60.0)  # round to nearest minute
    h = int(math.floor(hours))
    m = int(math.floor((hours - h) * 60.0))
    return f"{h:02d}:{m:02d}"


def compute_prayer_times(
    target_date: date,
    lat: float,
    lng: float,
    tz_offset: float,
    method: str = "Egypt",
    asr_juristic: str = "Standard",
    is_ramadan: bool = False,
) -> Dict[str, str]:
    m_cfg = CALCULATION_METHODS.get(method, CALCULATION_METHODS["Egypt"])
    jd = _julian_day(target_date.year, target_date.month, target_date.day) - lng / (15.0 * 24.0)

    # Initial fractional day estimates
    t_fajr, t_sunrise, t_dhuhr, t_asr, t_sunset, t_isha = 5 / 24, 6 / 24, 12 / 24, 15 / 24, 18 / 24, 19.5 / 24
    asr_factor = 2 if asr_juristic == "Hanafi" else 1

    # 2 iterations for high precision
    for _ in range(2):
        fajr = _sun_angle_time(jd, lat, m_cfg["fajr"], t_fajr, "ccw")
        sunrise = _sun_angle_time(jd, lat, 0.833, t_sunrise, "ccw")
        dhuhr = _mid_day(jd, t_dhuhr) + 1.0 / 60.0  # 1-min zawal margin
        asr = _asr_time(jd, lat, asr_factor, t_asr)
        maghrib = _sun_angle_time(jd, lat, 0.833, t_sunset, "cw")
        if m_cfg["isha_min"] is not None:
            mins = 120 if (method == "Makkah" and is_ramadan) else m_cfg["isha_min"]
            isha = maghrib + mins / 60.0
        else:
            isha = _sun_angle_time(jd, lat, m_cfg["isha"], t_isha, "cw")

        t_fajr, t_sunrise, t_dhuhr, t_asr, t_sunset, t_isha = (
            fajr / 24,
            sunrise / 24,
            dhuhr / 24,
            asr / 24,
            maghrib / 24,
            isha / 24,
        )

    shift = tz_offset - lng / 15.0
    times_raw = {
        "fajr": fajr + shift,
        "sunrise": sunrise + shift,
        "dhuhr": dhuhr + shift,
        "asr": asr + shift,
        "maghrib": maghrib + shift,
        "isha": isha + shift,
    }
    return {k: _format_hour(v) for k, v in times_raw.items()}


def get_city_by_id(city_id: str) -> Optional[Dict]:
    for c in CITIES:
        if c["id"] == city_id:
            return c
    return None
