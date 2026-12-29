#!/bin/sh
set -eu
url="http://127.0.0.1:${NOCLOOP_PORT:-4178}"
attempt=0
while ! curl --silent --fail --max-time 2 "$url/healthz" >/dev/null; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 15 ]; then
    exec chromium --kiosk --no-first-run --user-data-dir="$HOME/.nocloop-screen" "file://$HOME/NocLoop/packaging/retry.html"
  fi
  sleep 2
done
exec chromium --kiosk --no-first-run --user-data-dir="$HOME/.nocloop-screen" "$url/"
