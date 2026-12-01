from datetime import datetime, timedelta, timezone
from typing import Optional, List
import bcrypt
import jwt
from fastapi import Depends, HTTPException, Header, Request
from app.config import SECRET_KEY, JWT_ALGORITHM, ACCESS_TOKEN_EXPIRE_DAYS
from app.database import db_session


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: int, email: str, role: str) -> str:
    payload = {
        "sub": str(user_id),
        "email": email,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> Optional[dict]:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[JWT_ALGORITHM])
    except Exception:
        return None


def get_current_user_optional(
    authorization: Optional[str] = Header(default=None),
) -> Optional[dict]:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    payload = decode_token(token)
    if not payload or "sub" not in payload:
        return None
    with db_session() as conn:
        row = conn.execute(
            "SELECT id, name, email, role, is_active, avatar_url, preferences_json, created_at FROM users WHERE id = ?",
            (int(payload["sub"]),),
        ).fetchone()
    if not row or not row["is_active"]:
        return None
    return dict(row)


def get_current_user(user: Optional[dict] = Depends(get_current_user_optional)) -> dict:
    if not user:
        raise HTTPException(status_code=401, detail="يلزم تسجيل الدخول للوصول إلى هذه الميزة")
    return user


def require_roles(allowed_roles: List[str]):
    def checker(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in allowed_roles:
            raise HTTPException(status_code=403, detail="ليست لديك الصلاحية الكافية لتنفيذ هذا الإجراء")
        return user
    return checker


def resolve_owner_key(
    user: Optional[dict] = Depends(get_current_user_optional),
    x_guest_id: Optional[str] = Header(default=None),
) -> str:
    if user:
        return f"user:{user['id']}"
    if x_guest_id and len(x_guest_id) >= 8:
        safe_id = "".join(ch for ch in x_guest_id if ch.isalnum() or ch in "-_")[:64]
        return f"guest:{safe_id}"
    return "guest:default"
