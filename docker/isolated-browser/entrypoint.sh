#!/usr/bin/env bash
set -euo pipefail

DISPLAY_NUM="${DISPLAY:-:99}"
SCREEN_WIDTH="${SCREEN_WIDTH:-1440}"
SCREEN_HEIGHT="${SCREEN_HEIGHT:-900}"
START_URL="${BROWSER_START_URL:-https://www.google.com}"
FORWARD_PORTS="${FORWARD_HOST_PORTS:-3000,4000,9000}"

PIDS=()
CHROME_PID=""
STOP_REQUESTED=0

cleanup() {
  STOP_REQUESTED=1
  trap - TERM INT EXIT
  for pid in "${PIDS[@]:-}" ${CHROME_PID:+"$CHROME_PID"}; do
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
  done
  wait || true
}
trap cleanup TERM INT EXIT

# 1. Start virtual X display
Xvfb "$DISPLAY_NUM" -screen 0 "${SCREEN_WIDTH}x${SCREEN_HEIGHT}x24" -ac -nolisten tcp &
PIDS+=($!)

for _ in $(seq 1 50); do
  if [ -S "/tmp/.X11-unix/X${DISPLAY_NUM#:}" ]; then
    break
  fi
  sleep 0.1
done

# 2. Window manager, local VNC server, and browser-accessible noVNC gateway
openbox &
PIDS+=($!)

x11vnc -display "$DISPLAY_NUM" -listen 127.0.0.1 -rfbport 5900 -forever -shared -nopw -quiet &
PIDS+=($!)

websockify --web=/usr/share/novnc 0.0.0.0:6080 127.0.0.1:5900 &
PIDS+=($!)

# 3. Forward selected host dev ports (e.g. 3000,4000,9000) into container loopback
IFS=',' read -ra PORT_LIST <<< "$FORWARD_PORTS"
for raw_port in "${PORT_LIST[@]}"; do
  port="$(echo "$raw_port" | tr -d '[:space:]')"
  if [[ "$port" =~ ^[0-9]+$ ]] && [ "$port" -ge 1 ] && [ "$port" -le 65535 ]; then
    socat "TCP-LISTEN:${port},bind=127.0.0.1,fork,reuseaddr" "TCP:host.docker.internal:${port}" &
    PIDS+=($!)
  fi
done

# 4. Expose Chromium's internal loopback CDP (9223) on container 0.0.0.0:9222
socat TCP-LISTEN:9222,bind=0.0.0.0,fork,reuseaddr TCP:127.0.0.1:9223 &
PIDS+=($!)

# 5. Keep isolated Chromium running on virtual display until container stops
while [ "$STOP_REQUESTED" -eq 0 ]; do
  rm -f /data/chrome-profile/SingletonLock /data/chrome-profile/SingletonSocket /data/chrome-profile/SingletonCookie

  chromium \
    --no-sandbox \
    --disable-dev-shm-usage \
    --no-first-run \
    --no-default-browser-check \
    --disable-background-networking \
    --user-data-dir=/data/chrome-profile \
    --remote-debugging-address=127.0.0.1 \
    --remote-debugging-port=9223 \
    --remote-allow-origins='*' \
    --window-position=0,0 \
    --window-size="${SCREEN_WIDTH},${SCREEN_HEIGHT}" \
    "$START_URL" &
  CHROME_PID=$!

  wait "$CHROME_PID" || true
  CHROME_PID=""
  [ "$STOP_REQUESTED" -eq 0 ] || break
  sleep 1
done
