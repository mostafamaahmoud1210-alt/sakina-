from datetime import date
import secrets
from typing import Optional
from fastapi import APIRouter, Depends, File, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field
from app.auth import get_current_user_optional
from app.database import db_session
from app.services.storage import save_uploaded_bytes

router = APIRouter(prefix="/api/charity", tags=["charity"])


class CharityPageCreate(BaseModel):
    deceased_name: str = Field(min_length=2, max_length=120)
    relation_ar: str = Field(default="", max_length=80)
    death_date: str = Field(default="", max_length=40)
    photo_url: str = Field(default="", max_length=300)
    personal_dua: str = Field(min_length=5, max_length=1000)
    allow_visitor_duas: bool = True
    is_public: bool = True


class CharityPageUpdate(BaseModel):
    deceased_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    relation_ar: Optional[str] = Field(default=None, max_length=80)
    death_date: Optional[str] = Field(default=None, max_length=40)
    photo_url: Optional[str] = Field(default=None, max_length=300)
    personal_dua: Optional[str] = Field(default=None, min_length=5, max_length=1000)
    allow_visitor_duas: Optional[bool] = None
    is_public: Optional[bool] = None


class VisitorDuaCreate(BaseModel):
    visitor_name: str = Field(default="محب للدعاء", max_length=60)
    dua_text: str = Field(min_length=4, max_length=600)


def _check_owner(page: dict, user: Optional[dict], guest_token: Optional[str]) -> bool:
    if user and user["role"] in ("super_admin", "moderator"):
        return True
    if user and page["owner_user_id"] == user["id"]:
        return True
    if guest_token and page["owner_guest_token"] and page["owner_guest_token"] == guest_token:
        return True
    return False


@router.get("/pages")
def list_charity_pages(
    mine_only: bool = False,
    user: Optional[dict] = Depends(get_current_user_optional),
    x_guest_id: Optional[str] = Header(default=None),
):
    with db_session() as conn:
        if mine_only:
            if user and x_guest_id:
                rows = conn.execute(
                    "SELECT * FROM charity_pages WHERE status = 'published' AND (owner_user_id = ? OR owner_guest_token = ?) ORDER BY id DESC",
                    (user["id"], x_guest_id),
                ).fetchall()
            elif user:
                rows = conn.execute(
                    "SELECT * FROM charity_pages WHERE status = 'published' AND owner_user_id = ? ORDER BY id DESC",
                    (user["id"],),
                ).fetchall()
            elif x_guest_id:
                rows = conn.execute(
                    "SELECT * FROM charity_pages WHERE status = 'published' AND owner_guest_token = ? ORDER BY id DESC",
                    (x_guest_id,),
                ).fetchall()
            else:
                rows = []
        else:
            rows = conn.execute(
                "SELECT * FROM charity_pages WHERE status = 'published' AND is_public = 1 ORDER BY id DESC LIMIT 60"
            ).fetchall()

        pages = []
        for r in rows:
            p = dict(r)
            p["can_edit"] = _check_owner(p, user, x_guest_id)
            p.pop("owner_guest_token", None)
            pages.append(p)
    return {"pages": pages}


@router.post("/pages")
def create_charity_page(
    body: CharityPageCreate,
    user: Optional[dict] = Depends(get_current_user_optional),
    x_guest_id: Optional[str] = Header(default=None),
):
    slug = f"memorial-{secrets.token_hex(4)}"
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO charity_pages
            (slug, owner_user_id, owner_guest_token, deceased_name, relation_ar, death_date, photo_url, personal_dua, allow_visitor_duas, is_public)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                slug,
                user["id"] if user else None,
                x_guest_id if not user else None,
                body.deceased_name.strip(),
                body.relation_ar.strip(),
                body.death_date.strip(),
                body.photo_url.strip(),
                body.personal_dua.strip(),
                1 if body.allow_visitor_duas else 0,
                1 if body.is_public else 0,
            ),
        )
        page = dict(conn.execute("SELECT * FROM charity_pages WHERE id = ?", (cur.lastrowid,)).fetchone())
    page["can_edit"] = True
    page.pop("owner_guest_token", None)
    return {"page": page}


@router.get("/pages/{slug}")
def get_charity_page(
    slug: str,
    user: Optional[dict] = Depends(get_current_user_optional),
    x_guest_id: Optional[str] = Header(default=None),
):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM charity_pages WHERE slug = ? AND status = 'published'", (slug,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="صفحة الصدقة الجارية غير موجودة أو غير متاحة")
        conn.execute("UPDATE charity_pages SET visit_count = visit_count + 1 WHERE id = ?", (row["id"],))
        page = dict(row)
        page["visit_count"] += 1
        visitor_duas = [
            dict(d)
            for d in conn.execute(
                "SELECT id, visitor_name, dua_text, created_at FROM charity_visitor_duas WHERE page_id = ? AND status = 'published' ORDER BY id DESC LIMIT 100",
                (page["id"],),
            ).fetchall()
        ]

        # Rotating daily content per visit/day
        rot_idx = (date.today().toordinal() + page["visit_count"])
        duas = [dict(r) for r in conn.execute("SELECT * FROM duas WHERE status = 'published' ORDER BY id").fetchall()]
        hadiths = [dict(r) for r in conn.execute("SELECT * FROM hadiths WHERE status = 'published' ORDER BY id").fetchall()]
        deeds = [dict(r) for r in conn.execute("SELECT * FROM good_deeds WHERE status = 'published' ORDER BY id").fetchall()]
        ayahs = [dict(r) for r in conn.execute("SELECT a.*, s.name_ar AS surah_name_ar FROM quran_ayahs a JOIN quran_surahs s ON s.number = a.surah_number ORDER BY a.id").fetchall()]

    page["can_edit"] = _check_owner(page, user, x_guest_id)
    page.pop("owner_guest_token", None)
    return {
        "page": page,
        "visitor_duas": visitor_duas,
        "rotating_content": {
            "dua": duas[rot_idx % len(duas)] if duas else None,
            "hadith": hadiths[rot_idx % len(hadiths)] if hadiths else None,
            "good_deed": deeds[rot_idx % len(deeds)] if deeds else None,
            "verse": ayahs[rot_idx % len(ayahs)] if ayahs else None,
        },
        "disclaimer_ar": "تنويه: الدعاء والذكر والتسبيح عبر هذه الصفحة من الصدقة الجارية المعنوية والدعاء بالرحمة، ولا يُعد تبرعاً مالياً.",
    }


@router.put("/pages/{slug}")
def update_charity_page(
    slug: str,
    body: CharityPageUpdate,
    user: Optional[dict] = Depends(get_current_user_optional),
    x_guest_id: Optional[str] = Header(default=None),
):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM charity_pages WHERE slug = ? AND status != 'deleted'", (slug,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="الصفحة غير موجودة")
        if not _check_owner(dict(row), user, x_guest_id):
            raise HTTPException(status_code=403, detail="لا تملك صلاحية تعديل هذه الصفحة")

        fields = []
        params = []
        if body.deceased_name is not None:
            fields.append("deceased_name = ?")
            params.append(body.deceased_name.strip())
        if body.relation_ar is not None:
            fields.append("relation_ar = ?")
            params.append(body.relation_ar.strip())
        if body.death_date is not None:
            fields.append("death_date = ?")
            params.append(body.death_date.strip())
        if body.photo_url is not None:
            fields.append("photo_url = ?")
            params.append(body.photo_url.strip())
        if body.personal_dua is not None:
            fields.append("personal_dua = ?")
            params.append(body.personal_dua.strip())
        if body.allow_visitor_duas is not None:
            fields.append("allow_visitor_duas = ?")
            params.append(1 if body.allow_visitor_duas else 0)
        if body.is_public is not None:
            fields.append("is_public = ?")
            params.append(1 if body.is_public else 0)

        if fields:
            fields.append("updated_at = datetime('now')")
            params.append(row["id"])
            conn.execute(f"UPDATE charity_pages SET {', '.join(fields)} WHERE id = ?", params)

        updated = dict(conn.execute("SELECT * FROM charity_pages WHERE id = ?", (row["id"],)).fetchone())
    updated["can_edit"] = True
    updated.pop("owner_guest_token", None)
    return {"page": updated}


@router.delete("/pages/{slug}")
def delete_charity_page(
    slug: str,
    user: Optional[dict] = Depends(get_current_user_optional),
    x_guest_id: Optional[str] = Header(default=None),
):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM charity_pages WHERE slug = ? AND status != 'deleted'", (slug,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="الصفحة غير موجودة")
        if not _check_owner(dict(row), user, x_guest_id):
            raise HTTPException(status_code=403, detail="لا تملك صلاحية حذف هذه الصفحة")
        conn.execute("UPDATE charity_pages SET status = 'deleted', updated_at = datetime('now') WHERE id = ?", (row["id"],))
    return {"message": "تم حذف صفحة الصدقة الجارية بنجاح"}


@router.post("/pages/{slug}/duas")
def add_visitor_dua(slug: str, body: VisitorDuaCreate):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM charity_pages WHERE slug = ? AND status = 'published'", (slug,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="الصفحة غير موجودة")
        if not row["allow_visitor_duas"]:
            raise HTTPException(status_code=403, detail="أوقف صاحب الصفحة استقبال أدعية الزوار حالياً")
        cur = conn.execute(
            "INSERT INTO charity_visitor_duas (page_id, visitor_name, dua_text) VALUES (?, ?, ?)",
            (row["id"], (body.visitor_name or "محب للدعاء").strip(), body.dua_text.strip()),
        )
        created = dict(conn.execute("SELECT id, visitor_name, dua_text, created_at FROM charity_visitor_duas WHERE id = ?", (cur.lastrowid,)).fetchone())
    return {"dua": created}


@router.post("/upload-photo")
async def upload_charity_photo(file: UploadFile = File(...)):
    ext = (file.filename or "").rsplit(".", 1)[-1].lower()
    if ext not in ("jpg", "jpeg", "png", "webp"):
        raise HTTPException(status_code=400, detail="يسمح فقط بصور JPG أو PNG أو WebP")
    content = await file.read()
    if len(content) > 3 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="الحد الأقصى لحجم الصورة 3 ميجابايت")
    filename = f"charity_{secrets.token_hex(8)}.{ext}"
    url = await save_uploaded_bytes("charity", filename, content, file.content_type or f"image/{ext}")
    return {"photo_url": url}
