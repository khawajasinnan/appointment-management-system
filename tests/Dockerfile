# Self-contained UI test runner: Python + Chromium/ChromeDriver (Selenium, Pylenium)
# + Playwright Chromium. Used by Jenkins and GitHub Actions:
#   docker build -t appointment-ui-tests tests
#   docker run --rm --network host -e APP_URL=http://localhost:8080 appointment-ui-tests
FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    CHROME_BIN=/usr/bin/chromium \
    CHROMEDRIVER_PATH=/usr/bin/chromedriver \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    RESULTS_DIR=/results

RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium chromium-driver libatomic1 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /tests
COPY requirements.txt .
RUN pip install -r requirements.txt \
 && playwright install --with-deps chromium

COPY . .
# Copy Pylenium's conftest (not `pylenium init`, which overwrites pylenium.json), and let any user (Jenkins runs as non-root) write results.
RUN sed -i "s/\r$//" run-ui-tests.sh && chmod +x run-ui-tests.sh \
 && python -c "import os, shutil, pylenium; shutil.copy(os.path.join(os.path.dirname(pylenium.__file__), 'scripts', 'conftest.py'), 'ui/pylenium/conftest.py')" \
 && mkdir -p /results && chmod -R a+rwX /tests /results /ms-playwright

ENTRYPOINT ["./run-ui-tests.sh"]
