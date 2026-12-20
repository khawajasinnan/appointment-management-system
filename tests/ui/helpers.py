"""Shared helpers for the UI test suites (Playwright, Selenium and Pylenium).

Test data is created through the public REST API so every UI test starts from
a known state and focuses on one user flow.
"""
import os
import time
import uuid

import requests

APP_URL = os.environ.get("APP_URL", "http://localhost:8080").rstrip("/")
PASSWORD = "Passw0rd123"


def unique_email(prefix="user"):
    return f"{prefix}-{uuid.uuid4().hex[:10]}@example.com"


def wait_for_app(timeout=180):
    """Blocks until the frontend and the backend (through the proxy) are healthy."""
    deadline = time.time() + timeout
    last_error = None
    while time.time() < deadline:
        try:
            if requests.get(f"{APP_URL}/api/health", timeout=5).status_code == 200:
                return
        except requests.RequestException as error:  # app still starting
            last_error = error
        time.sleep(2)
    raise RuntimeError(f"Application at {APP_URL} is not healthy: {last_error}")


def api_register(name="UI Tester", prefix="ui"):
    email = unique_email(prefix)
    res = requests.post(
        f"{APP_URL}/api/auth/register",
        json={"name": name, "email": email, "password": PASSWORD, "phone": "+92 300 0000000"},
        timeout=10,
    )
    res.raise_for_status()
    return {"name": name, "email": email, "password": PASSWORD, "token": res.json()["token"]}


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def api_free_slot(token, from_end=True):
    """Returns (date, time) of a free slot; searches from the end of the booking window
    so API-created bookings do not collide with slots the UI tests click on."""
    dates = requests.get(f"{APP_URL}/api/slots/dates", headers=_auth(token), timeout=10).json()["dates"]
    ordered = list(reversed(dates)) if from_end else dates
    for entry in ordered:
        if entry["available"] == 0:
            continue
        slots = requests.get(
            f"{APP_URL}/api/slots", params={"date": entry["date"]}, headers=_auth(token), timeout=10
        ).json()["slots"]
        free = [s["time"] for s in slots if s["available"]]
        if free:
            return entry["date"], free[0]
    raise RuntimeError("No free slot available")


def api_book(token, reason="Booked by API for UI test"):
    date, slot_time = api_free_slot(token)
    res = requests.post(
        f"{APP_URL}/api/appointments",
        json={"date": date, "time": slot_time, "reason": reason},
        headers=_auth(token),
        timeout=10,
    )
    res.raise_for_status()
    return res.json()["appointment"]
