import sqlite3
from contextlib import contextmanager
from typing import Any, Iterable, Optional, Sequence
from app.config import DATABASE_URL, DB_PATH

IS_POSTGRES = DATABASE_URL.startswith(("postgres://", "postgresql://"))


class CompatRow(dict):
    """Dict-like row that also supports integer indexing like sqlite3.Row."""

    def __getitem__(self, key: Any) -> Any:
        if isinstance(key, int):
            return list(self.values())[key]
        return super().__getitem__(key)


def _translate_sql_for_pg(sql: str) -> str:
    out = sql.replace("datetime('now')", "CURRENT_TIMESTAMP")
    out = out.replace("?", "%s")
    return out


class CompatCursor:
    def __init__(self, raw_cursor, is_pg: bool, lastrowid: Optional[int] = None):
        self._cur = raw_cursor
        self._is_pg = is_pg
        self.lastrowid = lastrowid if lastrowid is not None else getattr(raw_cursor, "lastrowid", None)

    def fetchone(self):
        row = self._cur.fetchone()
        if row is None:
            return None
        return CompatRow(row) if self._is_pg else row

    def fetchall(self):
        rows = self._cur.fetchall()
        if self._is_pg:
            return [CompatRow(r) for r in rows]
        return rows


class CompatConnection:
    def __init__(self, raw_conn, is_pg: bool):
        self._conn = raw_conn
        self._is_pg = is_pg

    def execute(self, sql: str, params: Sequence[Any] = ()):
        if not self._is_pg:
            cur = self._conn.execute(sql, params)
            return CompatCursor(cur, False)

        pg_sql = _translate_sql_for_pg(sql)
        cur = self._conn.cursor()
        stripped = pg_sql.strip().upper()
        need_returning = (
            stripped.startswith("INSERT INTO")
            and "ON CONFLICT" not in stripped
            and "RETURNING" not in stripped
            and "QURAN_SURAHS" not in stripped
            and "ALLAH_NAMES" not in stripped
            and "RAMADAN_DAYS" not in stripped
            and "SITE_SETTINGS" not in stripped
        )
        last_id = None
        if need_returning:
            cur.execute(pg_sql.rstrip().rstrip(";") + " RETURNING id", params)
            row = cur.fetchone()
            if row and "id" in row:
                last_id = row["id"]
        else:
            cur.execute(pg_sql, params)
        return CompatCursor(cur, True, lastrowid=last_id)

    def executemany(self, sql: str, seq_of_params: Iterable[Sequence[Any]]):
        if not self._is_pg:
            return self._conn.executemany(sql, seq_of_params)
        pg_sql = _translate_sql_for_pg(sql)
        cur = self._conn.cursor()
        cur.executemany(pg_sql, seq_of_params)
        return cur

    def executescript(self, script: str):
        if not self._is_pg:
            return self._conn.executescript(script)
        cur = self._conn.cursor()
        for stmt in script.split(";"):
            s = stmt.strip()
            if s:
                cur.execute(s)
        return cur

    def commit(self):
        self._conn.commit()

    def rollback(self):
        self._conn.rollback()

    def close(self):
        self._conn.close()


def get_connection() -> CompatConnection:
    if IS_POSTGRES:
        import psycopg
        from psycopg.rows import dict_row

        conn = psycopg.connect(DATABASE_URL, row_factory=dict_row, prepare_threshold=None)
        return CompatConnection(conn, True)

    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return CompatConnection(conn, False)


@contextmanager
def db_session():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


SQLITE_SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    is_active INTEGER NOT NULL DEFAULT 1,
    avatar_url TEXT,
    preferences_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS quran_surahs (
    number INTEGER PRIMARY KEY,
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    revelation_type TEXT NOT NULL,
    ayah_count INTEGER NOT NULL,
    juz_start INTEGER NOT NULL,
    page_start INTEGER NOT NULL,
    description_ar TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS quran_ayahs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    surah_number INTEGER NOT NULL,
    ayah_number INTEGER NOT NULL,
    text_uthmani TEXT NOT NULL,
    text_simple TEXT NOT NULL DEFAULT '',
    juz INTEGER NOT NULL DEFAULT 1,
    page INTEGER NOT NULL DEFAULT 1,
    tafsir_ar TEXT NOT NULL DEFAULT '',
    translation_en TEXT NOT NULL DEFAULT '',
    UNIQUE(surah_number, ayah_number),
    FOREIGN KEY (surah_number) REFERENCES quran_surahs(number) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reciters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    style_ar TEXT NOT NULL,
    country_ar TEXT NOT NULL DEFAULT '',
    bio_ar TEXT NOT NULL DEFAULT '',
    server_url TEXT NOT NULL,
    verse_audio_base TEXT NOT NULL DEFAULT '',
    source_license_note TEXT NOT NULL DEFAULT '',
    download_permitted INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'published',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS adhkar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    category_ar TEXT NOT NULL,
    title_ar TEXT NOT NULL DEFAULT '',
    text_ar TEXT NOT NULL,
    repeat_count INTEGER NOT NULL DEFAULT 1,
    source_ar TEXT NOT NULL,
    virtue_ar TEXT NOT NULL DEFAULT '',
    audio_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'published',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS duas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    category_ar TEXT NOT NULL,
    title_ar TEXT NOT NULL DEFAULT '',
    text_ar TEXT NOT NULL,
    source_ar TEXT NOT NULL,
    explanation_ar TEXT NOT NULL DEFAULT '',
    is_quranic INTEGER NOT NULL DEFAULT 0,
    is_prophetic INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'published',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hadiths (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    category_ar TEXT NOT NULL,
    text_ar TEXT NOT NULL,
    narrator_ar TEXT NOT NULL,
    source_ar TEXT NOT NULL,
    hadith_number TEXT NOT NULL DEFAULT '',
    grading_ar TEXT NOT NULL,
    explanation_ar TEXT NOT NULL,
    lesson_ar TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'published',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sunnahs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title_ar TEXT NOT NULL,
    explanation_ar TEXT NOT NULL,
    practical_ar TEXT NOT NULL,
    evidence_ar TEXT NOT NULL,
    reference_ar TEXT NOT NULL,
    category_ar TEXT NOT NULL DEFAULT 'سنن يومية',
    status TEXT NOT NULL DEFAULT 'published',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS allah_names (
    id INTEGER PRIMARY KEY,
    name_ar TEXT NOT NULL,
    transliteration TEXT NOT NULL DEFAULT '',
    meaning_ar TEXT NOT NULL,
    explanation_ar TEXT NOT NULL,
    reference_ar TEXT NOT NULL DEFAULT '',
    dua_ar TEXT NOT NULL DEFAULT '',
    reflection_ar TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'published'
);

CREATE TABLE IF NOT EXISTS stories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    category_ar TEXT NOT NULL,
    title_ar TEXT NOT NULL,
    summary_ar TEXT NOT NULL,
    content_ar TEXT NOT NULL,
    reading_minutes INTEGER NOT NULL DEFAULT 3,
    reference_ar TEXT NOT NULL,
    lesson_ar TEXT NOT NULL,
    related_verses_ar TEXT NOT NULL DEFAULT '',
    audio_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'published',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS good_deeds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title_ar TEXT NOT NULL,
    description_ar TEXT NOT NULL,
    encouragement_ar TEXT NOT NULL DEFAULT '',
    category_ar TEXT NOT NULL DEFAULT 'أعمال البر',
    status TEXT NOT NULL DEFAULT 'published'
);

CREATE TABLE IF NOT EXISTS ramadan_days (
    day_number INTEGER PRIMARY KEY,
    title_ar TEXT NOT NULL,
    verse_ar TEXT NOT NULL,
    verse_ref_ar TEXT NOT NULL,
    hadith_ar TEXT NOT NULL,
    hadith_ref_ar TEXT NOT NULL,
    dua_ar TEXT NOT NULL,
    dua_note_ar TEXT NOT NULL DEFAULT 'دعاء وتأمل عام (ليس مقيداً بيوم معين بدليل شرعي خاص)',
    dhikr_ar TEXT NOT NULL,
    good_deed_ar TEXT NOT NULL,
    sunnah_ar TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'published',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS calendar_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hijri_month INTEGER NOT NULL,
    hijri_day INTEGER NOT NULL,
    title_ar TEXT NOT NULL,
    description_ar TEXT NOT NULL,
    event_type TEXT NOT NULL DEFAULT 'occasion',
    is_calculated_note TEXT NOT NULL DEFAULT 'يعتمد الثبوت الرسمي على إعلان الرؤية الشرعية المحلية',
    status TEXT NOT NULL DEFAULT 'published'
);

CREATE TABLE IF NOT EXISTS user_state (
    owner_key TEXT NOT NULL,
    state_key TEXT NOT NULL,
    data_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (owner_key, state_key)
);

CREATE TABLE IF NOT EXISTS charity_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    owner_user_id INTEGER,
    owner_guest_token TEXT,
    deceased_name TEXT NOT NULL,
    relation_ar TEXT NOT NULL DEFAULT '',
    death_date TEXT NOT NULL DEFAULT '',
    photo_url TEXT NOT NULL DEFAULT '',
    personal_dua TEXT NOT NULL,
    allow_visitor_duas INTEGER NOT NULL DEFAULT 1,
    is_public INTEGER NOT NULL DEFAULT 1,
    visit_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'published',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS charity_visitor_duas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    page_id INTEGER NOT NULL,
    visitor_name TEXT NOT NULL DEFAULT 'محب للدعاء',
    dua_text TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'published',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (page_id) REFERENCES charity_pages(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS content_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_user_id INTEGER,
    content_type TEXT NOT NULL,
    content_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    reviewer_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title_ar TEXT NOT NULL,
    body_ar TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    target_role TEXT NOT NULL DEFAULT 'all',
    scheduled_for TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'published',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS analytics_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    visitor_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    route_name TEXT NOT NULL DEFAULT 'home',
    device_type TEXT NOT NULL DEFAULT 'unknown',
    created_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""

POSTGRES_SCHEMA = (
    SQLITE_SCHEMA.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "SERIAL PRIMARY KEY")
    .replace("TEXT NOT NULL DEFAULT (datetime('now'))", "TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)")
)


def init_db():
    with db_session() as conn:
        conn.executescript(POSTGRES_SCHEMA if IS_POSTGRES else SQLITE_SCHEMA)
