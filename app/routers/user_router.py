from datetime import date
import json
from typing import Dict
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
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


class TrackEventBody(BaseModel):
    event_type: str = Field(min_length=2, max_length=32)
    route_name: str = Field(default="home", max_length=60)
    device_type: str = Field(default="unknown", max_length=30)


ALLOWED_TRACK_EVENTS = {"visit", "pageview", "install_click", "app_installed"}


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


@router.post("/track")
def track_analytics_event(body: TrackEventBody, owner_key: str = Depends(resolve_owner_key)):
    if body.event_type not in ALLOWED_TRACK_EVENTS:
        raise HTTPException(status_code=400, detail="نوع الحدث غير مدعوم")
    today_str = date.today().isoformat()
    safe_route = (body.route_name or "home").strip()[:60]
    safe_device = (body.device_type or "unknown").strip()[:30]
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO analytics_events (visitor_id, event_type, route_name, device_type, created_date)
            VALUES (?, ?, ?, ?, ?)
            """,
            (owner_key, body.event_type, safe_route, safe_device, today_str),
        )
    return {"ok": True}
