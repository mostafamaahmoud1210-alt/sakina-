import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from app.auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.config import GOOGLE_CLIENT_ID, SMTP_HOST
from app.database import db_session

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterBody(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=6, max_length=128)


class LoginBody(BaseModel):
    email: str
    password: str


class ForgotPasswordBody(BaseModel):
    email: str


class ResetPasswordBody(BaseModel):
    token: str
    new_password: str = Field(min_length=6, max_length=128)


class ProfileUpdateBody(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    preferences: Optional[dict] = None


@router.get("/providers")
def auth_providers():
    return {
        "email_password": True,
        "guest_mode": True,
        "google_oauth": {
            "enabled": bool(GOOGLE_CLIENT_ID),
            "reason": "" if GOOGLE_CLIENT_ID else "تسجيل الدخول عبر جوجل غير مفعّل بعد (يتطلب ضبط GOOGLE_CLIENT_ID في إعدادات الخادم).",
        },
        "email_recovery_smtp": {
            "enabled": bool(SMTP_HOST),
            "note": "مفعّل لإرسال البريد" if SMTP_HOST else "وضع استعادة محلي آمن: يتم إنشاء رمز استعادة مؤقت داخل النظام لعدم ضبط خادم SMTP.",
        },
    }


@router.post("/register")
def register(body: RegisterBody):
    email = body.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="صيغة البريد الإلكتروني غير صحيحة")

    with db_session() as conn:
        setting_row = conn.execute("SELECT value_json FROM site_settings WHERE key = 'allow_registration'").fetchone()
        if setting_row and json.loads(setting_row["value_json"]) is False:
            raise HTTPException(status_code=403, detail="التسجيل الجديد مغلق حالياً من قِبل الإدارة")

        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="هذا البريد الإلكتروني مسجل بالفعل")

        cur = conn.execute(
            "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'user')",
            (body.name.strip(), email, hash_password(body.password)),
        )
        user_id = cur.lastrowid
        user = conn.execute(
            "SELECT id, name, email, role, is_active, preferences_json, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()

    token = create_access_token(user["id"], user["email"], user["role"])
    return {"access_token": token, "token_type": "bearer", "user": dict(user)}


@router.post("/login")
def login(body: LoginBody):
    email = body.email.strip().lower()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if not row or not verify_password(body.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="البريد الإلكتروني أو كلمة المرور غير صحيحة")
    if not row["is_active"]:
        raise HTTPException(status_code=403, detail="هذا الحساب معطّل، تواصل مع الإدارة")

    token = create_access_token(row["id"], row["email"], row["role"])
    user_data = {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "role": row["role"],
        "preferences_json": row["preferences_json"],
        "created_at": row["created_at"],
    }
    return {"access_token": token, "token_type": "bearer", "user": user_data}


@router.get("/me")
def get_me(user: dict = Depends(get_current_user)):
    return {"user": user}


@router.put("/profile")
def update_profile(body: ProfileUpdateBody, user: dict = Depends(get_current_user)):
    with db_session() as conn:
        if body.name is not None:
            conn.execute(
                "UPDATE users SET name = ?, updated_at = datetime('now') WHERE id = ?",
                (body.name.strip(), user["id"]),
            )
        if body.preferences is not None:
            conn.execute(
                "UPDATE users SET preferences_json = ?, updated_at = datetime('now') WHERE id = ?",
                (json.dumps(body.preferences, ensure_ascii=False), user["id"]),
            )
        updated = conn.execute(
            "SELECT id, name, email, role, preferences_json, created_at FROM users WHERE id = ?",
            (user["id"],),
        ).fetchone()
    return {"user": dict(updated)}


@router.post("/forgot-password")
def forgot_password(body: ForgotPasswordBody):
    email = body.email.strip().lower()
    with db_session() as conn:
        user = conn.execute("SELECT id, email FROM users WHERE email = ?", (email,)).fetchone()
        if not user:
            return {"message": "إذا كان البريد مسجلاً لدينا فستصلك تعليمات الاستعادة."}
        token = secrets.token_urlsafe(24)
        expires = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
        conn.execute(
            "INSERT INTO password_resets (user_id, token, expires_at) VALUES (?, ?, ?)",
            (user["id"], token, expires),
        )
    # In production with SMTP configured, send email. Without SMTP, return transparent dev-mode notice.
    resp = {"message": "تم إنشاء طلب استعادة كلمة المرور."}
    if not SMTP_HOST:
        resp["smtp_configured"] = False
        resp["dev_reset_token"] = token
        resp["note"] = "خادم البريد SMTP غير مضبوط؛ تم إظهار رمز الاستعادة هنا للتجربة المحلية الآمنة."
    else:
        resp["smtp_configured"] = True
    return resp


@router.post("/reset-password")
def reset_password(body: ResetPasswordBody):
    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM password_resets WHERE token = ? AND used = 0",
            (body.token.strip(),),
        ).fetchone()
        if not row or row["expires_at"] < now_iso:
            raise HTTPException(status_code=400, detail="رمز الاستعادة غير صالح أو منتهي الصلاحية")
        conn.execute(
            "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?",
            (hash_password(body.new_password), row["user_id"]),
        )
        conn.execute("UPDATE password_resets SET used = 1 WHERE id = ?", (row["id"],))
    return {"message": "تم تحديث كلمة المرور بنجاح، يمكنك تسجيل الدخول الآن."}
