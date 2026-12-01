import json
from typing import Dict
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.auth import resolve_owner_key
from app.database import db_session

router = APIRouter(prefix="/api/user", tags=["user"])

ALLOWED_STATE_KEYS = {
    "favorites",
    "bookmarks",
    "notes",
    "khatmah",
    "progress",
    "history",
    "settings",
    "notifications",
    "challenges",
    "tasbeeh",
    "ramadan_tracker",
}


class StateBody(BaseModel):
    data: Dict


class SyncAllBody(BaseModel):
    states: Dict[str, Dict]


@router.get("/state")
def get_all_states(owner_key: str = Depends(resolve_owner_key)):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT state_key, data_json, updated_at FROM user_state WHERE owner_key = ?",
            (owner_key,),
        ).fetchall()
    result = {}
    for r in rows:
        try:
            result[r["state_key"]] = json.loads(r["data_json"])
        except Exception:
            result[r["state_key"]] = {}
    return {"owner_key": owner_key, "states": result}


@router.put("/state/{state_key}")
def put_state(state_key: str, body: StateBody, owner_key: str = Depends(resolve_owner_key)):
    if state_key not in ALLOWED_STATE_KEYS:
        raise HTTPException(status_code=400, detail="مفتاح الحالة غير مسموح")
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO user_state (owner_key, state_key, data_json, updated_at)
            VALUES (?, ?, ?, datetime('now'))
            ON CONFLICT(owner_key, state_key) DO UPDATE SET
                data_json = excluded.data_json,
                updated_at = datetime('now')
            """,
            (owner_key, state_key, json.dumps(body.data, ensure_ascii=False)),
        )
    return {"ok": True, "state_key": state_key}


@router.post("/sync")
def sync_all_states(body: SyncAllBody, owner_key: str = Depends(resolve_owner_key)):
    with db_session() as conn:
        for state_key, data in body.states.items():
            if state_key not in ALLOWED_STATE_KEYS:
                continue
            conn.execute(
                """
                INSERT INTO user_state (owner_key, state_key, data_json, updated_at)
                VALUES (?, ?, ?, datetime('now'))
                ON CONFLICT(owner_key, state_key) DO UPDATE SET
                    data_json = excluded.data_json,
                    updated_at = datetime('now')
                """,
                (owner_key, state_key, json.dumps(data, ensure_ascii=False)),
            )
    return {"ok": True, "owner_key": owner_key}
