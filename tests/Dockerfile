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
    RESULTS_DIR=/results

RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium chromium-driver \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /tests
COPY requirements.txt .
RUN pip install -r requirements.txt \
 && playwright install --with-deps chromium

COPY . .
RUN chmod +x run-ui-tests.sh && (cd ui/pylenium && pylenium init >/dev/null)

ENTRYPOINT ["./run-ui-tests.sh"]
