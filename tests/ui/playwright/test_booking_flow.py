"""Playwright: registration, login error handling and the full booking lifecycle."""
import re

from playwright.sync_api import expect

from helpers import PASSWORD, api_register, unique_email


def login(page, user):
    page.goto("/")
    page.fill("#login-email", user["email"])
    page.fill("#login-password", user["password"])
    page.click("#login-submit")
    expect(page.locator("#welcome")).to_contain_text(user["name"])


def test_register_new_account_opens_dashboard(page):
    page.goto("/")
    page.click("#tab-register")
    page.fill("#register-name", "Playwright User")
    page.fill("#register-email", unique_email("pw"))
    page.fill("#register-phone", "+92 300 1112223")
    page.fill("#register-password", PASSWORD)
    page.click("#register-submit")

    expect(page.locator("#welcome")).to_have_text("Welcome, Playwright User")
    expect(page.locator("[data-testid=toast-success]").first).to_contain_text("Account created")
    expect(page.locator("#stat-upcoming")).to_have_text("0")


def test_login_with_wrong_password_shows_error(page):
    user = api_register()
    page.goto("/")
    page.fill("#login-email", user["email"])
    page.fill("#login-password", "WrongPassword1")
    page.click("#login-submit")
    expect(page.locator("#auth-message")).to_have_text("Invalid email or password")
    expect(page.locator("#app-view")).to_be_hidden()


def test_book_approve_and_cancel_appointment(page):
    user = api_register(name="Booking User")
    login(page, user)

    # Book: date -> slot -> reason -> submit
    page.click("#nav-book")
    # Not today: a slot less than 2 hours away cannot be cancelled (CANCELLATION_CUTOFF_HOURS), which
    # made this test fail when it ran early in the morning.
    page.locator(".date-btn:not([disabled])").nth(1).click()
    page.locator(".slot-btn:not([disabled])").first.click()
    page.fill("#reason", "Annual health check-up")
    page.click("#book-submit")

    expect(page.locator("#booking-result")).to_be_visible()
    appointment_id = page.locator("#booking-id").inner_text()
    assert re.fullmatch(r"APT-\d{8}-[0-9A-F]{8}", appointment_id)

    # View it in the history with status "pending"
    page.click("#nav-appointments")
    card = page.locator(f'#appointment-list .appointment-card[data-id="{appointment_id}"]')
    expect(card.locator("[data-testid=status]")).to_have_text("pending")

    # Approve
    card.locator(".btn-confirm").click()
    expect(card.locator("[data-testid=status]")).to_have_text("approved")

    # Cancel
    card.locator(".btn-cancel").click()
    page.click("#confirm-yes")
    expect(card.locator("[data-testid=status]")).to_have_text("cancelled")
    expect(card.locator(".btn-cancel")).to_have_count(0)
