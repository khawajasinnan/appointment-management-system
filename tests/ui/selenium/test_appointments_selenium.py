"""Selenium: login/logout, rescheduling and double-booking prevention in the UI."""
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from helpers import APP_URL, api_book, api_register

TIMEOUT = 15


def wait(driver):
    return WebDriverWait(driver, TIMEOUT)


def login(driver, user):
    driver.get(APP_URL)
    wait(driver).until(EC.visibility_of_element_located((By.ID, "login-email"))).send_keys(user["email"])
    driver.find_element(By.ID, "login-password").send_keys(user["password"])
    driver.find_element(By.ID, "login-submit").click()
    wait(driver).until(EC.text_to_be_present_in_element((By.ID, "welcome"), user["name"]))


def test_login_and_logout(driver):
    user = api_register(name="Selenium User")
    login(driver, user)
    assert driver.find_element(By.ID, "nav-user").text == "Selenium User"

    driver.find_element(By.ID, "logout-btn").click()
    wait(driver).until(EC.visibility_of_element_located((By.ID, "login-form")))
    message = wait(driver).until(EC.visibility_of_element_located((By.ID, "auth-message")))
    assert "logged out" in message.text


def test_reschedule_appointment(driver):
    user = api_register(name="Reschedule User")
    appointment = api_book(user["token"], reason="Reschedule via Selenium")
    login(driver, user)

    driver.find_element(By.ID, "nav-appointments").click()
    card_css = f'#appointment-list .appointment-card[data-id="{appointment["id"]}"]'
    card = wait(driver).until(EC.visibility_of_element_located((By.CSS_SELECTOR, card_css)))
    card.find_element(By.CSS_SELECTOR, ".btn-reschedule").click()

    # Choose the first available date and time in the modal
    wait(driver).until(EC.element_to_be_clickable((By.CSS_SELECTOR, "#reschedule-dates .date-btn:not([disabled])"))).click()
    slot = wait(driver).until(EC.element_to_be_clickable((By.CSS_SELECTOR, "#reschedule-slots .slot-btn:not([disabled])")))
    new_time = slot.text
    slot.click()
    driver.find_element(By.ID, "reschedule-submit").click()

    wait(driver).until(EC.text_to_be_present_in_element((By.ID, "toast-container"), "Appointment rescheduled successfully"))
    wait(driver).until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, f"{card_css} .when"), new_time))
    status = driver.find_element(By.CSS_SELECTOR, f"{card_css} [data-testid=status]").text
    assert status.lower() == "pending"


def test_already_booked_slot_cannot_be_selected(driver):
    first = api_register(name="First User")
    booked = api_book(first["token"], reason="Taken slot")
    second = api_register(name="Second User")
    login(driver, second)

    driver.find_element(By.ID, "nav-book").click()
    date_btn = wait(driver).until(
        EC.element_to_be_clickable((By.CSS_SELECTOR, f'.date-btn[data-date="{booked["date"]}"]'))
    )
    date_btn.click()
    slot = wait(driver).until(
        EC.presence_of_element_located((By.CSS_SELECTOR, f'.slot-btn[data-time="{booked["time"]}"]'))
    )
    assert slot.get_attribute("disabled") is not None
    assert slot.get_attribute("title") == "booked"
