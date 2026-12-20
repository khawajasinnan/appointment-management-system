"""Pylenium: profile management, appointment details and registration validation.

The Pylenium `py` fixture comes from the conftest.py shipped with Pylenium
(run-ui-tests.sh creates it automatically).
"""
import pytest

from helpers import APP_URL, api_book, api_register, unique_email, wait_for_app


@pytest.fixture(scope="module", autouse=True)
def app_ready():
    wait_for_app()


def login(py, user):
    py.visit(APP_URL)
    py.get("#login-email").type(user["email"])
    py.get("#login-password").type(user["password"])
    py.get("#login-submit").click()
    py.get("#welcome").should().contain_text(user["name"])


def test_update_profile(py):
    user = api_register(name="Pylenium User")
    login(py, user)

    py.get("#nav-profile").click()
    py.get("#profile-email").should().have_value(user["email"])
    py.get("#profile-name").clear().type("Pylenium Updated")
    py.get("#profile-phone").clear().type("+92 321 7654321")
    py.get("#profile-save").click()
    py.contains("Profile updated successfully")
    py.get("#nav-user").should().have_text("Pylenium Updated")

    # Data is persisted: reload and check again
    py.reload()
    py.get("#nav-profile").click()
    py.get("#profile-name").should().have_value("Pylenium Updated")


def test_view_appointment_details(py):
    user = api_register(name="Details User")
    appointment = api_book(user["token"], reason="Dental consultation")
    login(py, user)

    py.get("#nav-appointments").click()
    py.get(f'#appointment-list .appointment-card[data-id="{appointment["id"]}"] .btn-view').click()
    details = py.get("#appointment-details")
    details.should().contain_text(appointment["id"])
    details.should().contain_text("Dental consultation")
    details.should().contain_text("pending", case_sensitive=False)


def test_registration_rejects_weak_password(py):
    py.visit(APP_URL)
    py.get("#tab-register").click()
    py.get("#register-name").type("Weak Password")
    py.get("#register-email").type(unique_email("weak"))
    py.get("#register-password").type("short")
    py.get("#register-submit").click()
    py.get("#auth-message").should().contain_text("Password must be between 8 and 128 characters")
    assert py.get("#app-view").get_attribute("class").count("hidden") == 1
