from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from app.database import db_session

router = APIRouter(prefix="/api/quran", tags=["quran"])


class AyahCacheItem(BaseModel):
    surah_number: int
    ayah_number: int
    text_uthmani: str
    text_simple: str = ""
    juz: int = 1
    page: int = 1
    tafsir_ar: str = ""
    translation_en: str = ""


class SurahCacheBatch(BaseModel):
    ayahs: List[AyahCacheItem]


@router.get("/surahs")
def list_surahs(q: Optional[str] = Query(default=None), juz: Optional[int] = Query(default=None)):
    with db_session() as conn:
        sql = """
            SELECT s.*, COUNT(a.id) AS cached_ayahs
            FROM quran_surahs s
            LEFT JOIN quran_ayahs a ON a.surah_number = s.number
            WHERE 1=1
        """
        params = []
        if juz:
            sql += " AND s.juz_start = ?"
            params.append(juz)
        if q:
            sql += " AND (s.name_ar LIKE ? OR s.name_en LIKE ? OR CAST(s.number AS TEXT) = ?)"
            like = f"%{q.strip()}%"
            params.extend([like, like, q.strip()])
        sql += " GROUP BY s.number ORDER BY s.number ASC"
        rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
    return {"surahs": rows}


@router.get("/surahs/{surah_number}")
def get_surah(surah_number: int):
    if surah_number < 1 or surah_number > 114:
        raise HTTPException(status_code=404, detail="السورة غير موجودة")
    with db_session() as conn:
        surah = conn.execute("SELECT * FROM quran_surahs WHERE number = ?", (surah_number,)).fetchone()
        ayahs = conn.execute(
            "SELECT * FROM quran_ayahs WHERE surah_number = ? ORDER BY ayah_number ASC",
            (surah_number,),
        ).fetchall()
    return {
        "surah": dict(surah),
        "ayahs": [dict(a) for a in ayahs],
        "is_complete": len(ayahs) >= surah["ayah_count"],
        "api_source": "https://api.alquran.cloud/v1",
    }


@router.get("/page/{page_number}")
def get_mushaf_page(page_number: int):
    if page_number < 1 or page_number > 604:
        raise HTTPException(status_code=404, detail="الصفحة غير موجودة")
    with db_session() as conn:
        ayahs = conn.execute(
            """
            SELECT a.*, s.name_ar AS surah_name_ar, s.revelation_type
            FROM quran_ayahs a
            JOIN quran_surahs s ON s.number = a.surah_number
            WHERE a.page = ?
            ORDER BY a.surah_number ASC, a.ayah_number ASC
            """,
            (page_number,),
        ).fetchall()
    return {"page": page_number, "ayahs": [dict(a) for a in ayahs]}


@router.get("/search")
def search_quran(q: str = Query(min_length=1)):
    term = f"%{q.strip()}%"
    with db_session() as conn:
        surahs = conn.execute(
            "SELECT * FROM quran_surahs WHERE name_ar LIKE ? OR name_en LIKE ? ORDER BY number LIMIT 20",
            (term, term),
        ).fetchall()
        ayahs = conn.execute(
            """
            SELECT a.*, s.name_ar AS surah_name_ar
            FROM quran_ayahs a
            JOIN quran_surahs s ON s.number = a.surah_number
            WHERE a.text_simple LIKE ? OR a.text_uthmani LIKE ? OR a.tafsir_ar LIKE ?
            ORDER BY a.surah_number, a.ayah_number
            LIMIT 50
            """,
            (term, term, term),
        ).fetchall()
    return {
        "surahs": [dict(s) for s in surahs],
        "ayahs": [dict(a) for a in ayahs],
    }


@router.post("/cache")
def cache_surah_ayahs(batch: SurahCacheBatch):
    with db_session() as conn:
        for item in batch.ayahs:
            conn.execute(
                """
                INSERT INTO quran_ayahs (surah_number, ayah_number, text_uthmani, text_simple, juz, page, tafsir_ar, translation_en)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(surah_number, ayah_number) DO UPDATE SET
                    text_uthmani = COALESCE(NULLIF(excluded.text_uthmani, ''), quran_ayahs.text_uthmani),
                    text_simple = COALESCE(NULLIF(excluded.text_simple, ''), quran_ayahs.text_simple),
                    juz = excluded.juz,
                    page = excluded.page,
                    tafsir_ar = CASE WHEN excluded.tafsir_ar != '' THEN excluded.tafsir_ar ELSE quran_ayahs.tafsir_ar END,
                    translation_en = CASE WHEN excluded.translation_en != '' THEN excluded.translation_en ELSE quran_ayahs.translation_en END
                """,
                (
                    item.surah_number,
                    item.ayah_number,
                    item.text_uthmani,
                    item.text_simple,
                    item.juz,
                    item.page,
                    item.tafsir_ar,
                    item.translation_en,
                ),
            )
    return {"cached_count": len(batch.ayahs)}


@router.get("/reciters")
def list_reciters(q: Optional[str] = Query(default=None)):
    with db_session() as conn:
        sql = "SELECT * FROM reciters WHERE status = 'published'"
        params = []
        if q:
            sql += " AND (name_ar LIKE ? OR name_en LIKE ? OR style_ar LIKE ?)"
            like = f"%{q.strip()}%"
            params.extend([like, like, like])
        sql += " ORDER BY sort_order ASC, id ASC"
        rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
    return {"reciters": rows}
