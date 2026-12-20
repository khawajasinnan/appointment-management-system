"""Pytest plugin (loaded with `-p chrome_binary`).

pylenium.json cannot set the browser binary, so in the Docker test runner
ChromeDriver would start a browser on its own. This makes every ChromeOptions
object that Pylenium creates use the same Chromium as the Selenium suite
(the CHROME_BIN environment variable). Without CHROME_BIN it changes nothing.
"""
import os

from selenium import webdriver

_BaseChromeOptions = webdriver.ChromeOptions


class _ChromeOptions(_BaseChromeOptions):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if os.environ.get("CHROME_BIN"):
            self.binary_location = os.environ["CHROME_BIN"]


webdriver.ChromeOptions = _ChromeOptions
