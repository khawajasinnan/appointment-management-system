import os
import pathlib

import pytest
from selenium import webdriver
from selenium.webdriver.chrome.service import Service

from helpers import wait_for_app

RESULTS = pathlib.Path(os.environ.get("RESULTS_DIR", "test-results")) / "selenium"


@pytest.fixture(scope="session", autouse=True)
def app_ready():
    wait_for_app()


@pytest.fixture
def driver(request):
    options = webdriver.ChromeOptions()
    if os.environ.get("HEADLESS", "true").lower() != "false":
        options.add_argument("--headless=new")
    for arg in ("--no-sandbox", "--disable-dev-shm-usage", "--window-size=1366,900"):
        options.add_argument(arg)
    if os.environ.get("CHROME_BIN"):
        options.binary_location = os.environ["CHROME_BIN"]
    service = Service(os.environ["CHROMEDRIVER_PATH"]) if os.environ.get("CHROMEDRIVER_PATH") else Service()
    drv = webdriver.Chrome(options=options, service=service)
    drv.implicitly_wait(0)
    yield drv
    RESULTS.mkdir(parents=True, exist_ok=True)
    drv.save_screenshot(str(RESULTS / f"{request.node.name}.png"))
    drv.quit()
