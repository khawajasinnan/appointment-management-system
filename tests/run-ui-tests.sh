#!/usr/bin/env bash
# Runs the three UI test suites against APP_URL and writes JUnit reports.
# Exit code is non-zero if any suite fails, so the CI/CD pipeline stops.
set -u
cd "$(dirname "$0")"

export APP_URL="${APP_URL:-http://localhost:8080}"
export RESULTS_DIR="${RESULTS_DIR:-$(pwd)/test-results}"
export PYTHONIOENCODING=utf-8
export PYTHONPATH="$(pwd)/ui${PYTHONPATH:+:$PYTHONPATH}"
mkdir -p "$RESULTS_DIR"

# Pylenium's `py` fixture lives in the conftest.py shipped with the package.
# It is copied directly: `pylenium init` would also overwrite our pylenium.json/pytest.ini.
if [ ! -f ui/pylenium/conftest.py ]; then
  python -c "import os, shutil, pylenium; shutil.copy(os.path.join(os.path.dirname(pylenium.__file__), 'scripts', 'conftest.py'), 'ui/pylenium/conftest.py')"
fi

PYLENIUM_ARGS=()
if [ -n "${CHROMEDRIVER_PATH:-}" ]; then
  PYLENIUM_ARGS+=("--local_path=${CHROMEDRIVER_PATH}")
fi

echo "Running UI tests against ${APP_URL}"
status=0

echo "=== Playwright ==="
(cd ui/playwright && python -m pytest --junitxml="$RESULTS_DIR/playwright-junit.xml") || status=1

echo "=== Selenium ==="
(cd ui/selenium && python -m pytest --junitxml="$RESULTS_DIR/selenium-junit.xml") || status=1

echo "=== Pylenium ==="
(cd ui/pylenium && python -m pytest -p chrome_binary "${PYLENIUM_ARGS[@]}" --junitxml="$RESULTS_DIR/pylenium-junit.xml") || status=1

if [ "$status" -ne 0 ]; then
  echo "UI tests FAILED"
else
  echo "All UI tests passed"
fi
exit "$status"
