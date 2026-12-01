import os
import sys
import tempfile
from pathlib import Path

# Point test DB to a temporary file so production sakina.db stays clean
TEST_DB = Path(tempfile.gettempdir()) / "sakina_test.db"
if TEST_DB.exists():
    TEST_DB.unlink()
os.environ["SAKINA_DB_PATH"] = str(TEST_DB)

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient
from app.main import app


def run_tests():
    with TestClient(app) as client:
        # 1. Health & HTML Shell
        r = client.get("/api/health")
        assert r.status_code == 200 and r.json()["status"] == "ok"
        r = client.get("/")
        assert r.status_code == 200 and "سكينة" in r.text

        # 2. Quran metadata & starter verses + reciters
        surahs = client.get("/api/quran/surahs").json()["surahs"]
        assert len(surahs) == 114, f"Expected 114 surahs, got {len(surahs)}"
        fatihah = client.get("/api/quran/surahs/1").json()
        assert fatihah["is_complete"] is True and len(fatihah["ayahs"]) == 7
        reciters = client.get("/api/quran/reciters").json()["reciters"]
        assert len(reciters) == 11, f"Expected 11 reciters, got {len(reciters)}"

        # 3. 99 Names & Islamic Content
        names = client.get("/api/content/allah-names").json()["items"]
        assert len(names) == 99, f"Expected 99 names, got {len(names)}"
        ramadan = client.get("/api/content/ramadan?month_length=29").json()["days"]
        assert len(ramadan) == 29
        daily = client.get("/api/content/daily").json()
        assert daily["daily_dua"] and daily["daily_hadith"] and daily["daily_sunnah"]

        # 4. Prayer Times & Hijri Calendar
        cairo_p = client.get("/api/prayer/times?city_id=cairo&method=Egypt").json()
        makkah_p = client.get("/api/prayer/times?city_id=makkah&method=Makkah").json()
        assert cairo_p["times"]["fajr"] != makkah_p["times"]["fajr"]
        assert len(cairo_p["times"]) == 6
        monthly = client.get("/api/prayer/monthly?year=2026&month=12&city_id=alexandria").json()
        assert len(monthly["days"]) == 31
        cal = client.get("/api/prayer/calendar?year=2026&month=12").json()
        assert len(cal["days"]) == 31

        # 5. Auth: Register, Login, Profile, Forgot/Reset Password
        reg = client.post("/api/auth/register", json={
            "name": "أحمد التجريبي",
            "email": "ahmed_test@example.com",
            "password": "Password123",
        })
        assert reg.status_code == 200
        user_token = reg.json()["access_token"]
        me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {user_token}"})
        assert me.status_code == 200 and me.json()["user"]["role"] == "user"

        # Non-admin blocked from admin endpoints
        blk = client.get("/api/admin/overview", headers={"Authorization": f"Bearer {user_token}"})
        assert blk.status_code == 403

        # 6. User state sync
        put_st = client.put(
            "/api/user/state/tasbeeh",
            headers={"Authorization": f"Bearer {user_token}"},
            json={"data": {"active_dhikr": "سبحان الله", "count": 33}},
        )
        assert put_st.status_code == 200
        got_st = client.get("/api/user/state", headers={"Authorization": f"Bearer {user_token}"}).json()
        assert got_st["states"]["tasbeeh"]["count"] == 33

        # 7. Sadaqah Jariyah CRUD & visitor duas
        ch_create = client.post(
            "/api/charity/pages",
            headers={"Authorization": f"Bearer {user_token}"},
            json={
                "deceased_name": "المرحوم عبد الرحمن",
                "relation_ar": "الجد الكريم",
                "personal_dua": "اللهم ارحمه واغفر له واجعل قبره نوراً.",
                "allow_visitor_duas": True,
                "is_public": True,
            },
        )
        assert ch_create.status_code == 200
        slug = ch_create.json()["page"]["slug"]
        vd = client.post(f"/api/charity/pages/{slug}/duas", json={"visitor_name": "محمود", "dua_text": "اللهم ارحمه رحمة واسعة."})
        assert vd.status_code == 200
        detail = client.get(f"/api/charity/pages/{slug}").json()
        assert len(detail["visitor_duas"]) == 1 and detail["rotating_content"]["dua"] is not None
        upd = client.put(f"/api/charity/pages/{slug}", headers={"Authorization": f"Bearer {user_token}"}, json={"deceased_name": "المرحوم بإذن الله عبد الرحمن"})
        assert upd.status_code == 200

        # 8. Analytics tracking + Content Report + Admin Login & CMS + Moderation
        tr1 = client.post("/api/user/track", headers={"X-Guest-Id": "g_visitor_1"}, json={"event_type": "visit", "route_name": "home", "device_type": "mobile"})
        tr2 = client.post("/api/user/track", headers={"X-Guest-Id": "g_visitor_1"}, json={"event_type": "app_installed", "route_name": "install", "device_type": "standalone"})
        assert tr1.status_code == 200 and tr2.status_code == 200

        rep = client.post("/api/content/report", json={"content_type": "dua", "content_id": "1", "reason": "مراجعة نص", "details": "تجربة"})
        assert rep.status_code == 200

        adm_login = client.post("/api/auth/login", json={"email": "admin@sakina.app", "password": "SakinaAdmin@2026"})
        assert adm_login.status_code == 200
        adm_token = adm_login.json()["access_token"]
        adm_hdr = {"Authorization": f"Bearer {adm_token}"}

        ov = client.get("/api/admin/overview", headers=adm_hdr).json()
        assert ov["stats"]["pending_reports"] >= 1
        assert ov["analytics"]["unique_visitors"] >= 1
        assert ov["analytics"]["total_visits"] >= 1
        assert ov["analytics"]["app_installs"] >= 1

        # Admin create & delete dhikr
        new_dh = client.post("/api/admin/content/adhkar", headers=adm_hdr, json={
            "fields": {
                "category": "morning",
                "category_ar": "أذكار الصباح",
                "title_ar": "ذكر تجريبي",
                "text_ar": "لا إله إلا الله وحده لا شريك له",
                "repeat_count": 1,
                "source_ar": "صحيح مسلم",
                "status": "draft",
            }
        })
        assert new_dh.status_code == 200
        new_id = new_dh.json()["item"]["id"]
        del_dh = client.delete(f"/api/admin/content/adhkar/{new_id}", headers=adm_hdr)
        assert del_dh.status_code == 200

        print("ALL SAKINA BACKEND & API TESTS PASSED!")


if __name__ == "__main__":
    run_tests()
