import os
import pathlib

import pytest
from playwright.sync_api import sync_playwright

from helpers import APP_URL, wait_for_app

RESULTS = pathlib.Path(os.environ.get("RESULTS_DIR", "test-results")) / "playwright"
HEADLESS = os.environ.get("HEADLESS", "true").lower() != "false"


@pytest.fixture(scope="session")
def browser():
    wait_for_app()
    with sync_playwright() as p:
        instance = p.chromium.launch(headless=HEADLESS, args=["--no-sandbox"])
        yield instance
        instance.close()


@pytest.fixture
def page(browser, request):
    context = browser.new_context(viewport={"width": 1366, "height": 900}, base_url=APP_URL)
    pg = context.new_page()
    pg.set_default_timeout(15000)
    yield pg
    RESULTS.mkdir(parents=True, exist_ok=True)
    pg.screenshot(path=str(RESULTS / f"{request.node.name}.png"), full_page=True)
    context.close()
