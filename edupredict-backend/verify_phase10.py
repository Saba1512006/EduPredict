"""Live HTTP verifier for Phase 10; credentials are loaded from Config."""

import json
import urllib.error
import urllib.request

from config import Config


BASE_URL = "http://127.0.0.1:5000/api"


def request(path, token=None, payload=None):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    call = urllib.request.Request(BASE_URL + path, data=data, headers=headers)
    try:
        with urllib.request.urlopen(call, timeout=10) as response:
            return response.status, json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read().decode("utf-8"))


def main():
    accounts = {
        "admin": (Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD),
        "teacher": (Config.DEMO_TEACHER_EMAIL, Config.DEMO_TEACHER_PASSWORD),
        "student": (Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD),
        "analyst": (Config.DEMO_ANALYST_EMAIL, Config.DEMO_ANALYST_PASSWORD),
    }
    output = {}
    tokens = {}
    for role, (email, password) in accounts.items():
        login_status, login = request("/auth/login", payload={"email": email, "password": password})
        token = login.get("token")
        tokens[role] = token
        dashboard_status, dashboard = request(f"/dashboards/{role}", token)
        event_status, events = request("/dashboard/events?after=2000-01-01T00:00:00Z&limit=10", token)
        data = dashboard.get("data") or {}
        output[role] = {
            "login_status": login_status,
            "dashboard_status": dashboard_status,
            "event_status": event_status,
            "event_strategy": (events.get("data") or {}).get("strategy"),
            "event_count": len((events.get("data") or {}).get("events") or []),
            "generated_at": data.get("generated_at"),
            "summary": data.get("counts") or data.get("dataset_quality") or data.get("academic_summary"),
        }
    denied_status, _ = request("/dashboards/admin", tokens["student"])
    output["student_to_admin_status"] = denied_status
    print(json.dumps(output, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
