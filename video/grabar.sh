#!/bin/bash
# Graba la toma completa en build/raw.mp4 (Xvfb + Chromium + ffmpeg)
cd "$(dirname "$0")"; mkdir -p build
pgrep -f "http.server 8765" >/dev/null || (python3 -m http.server 8765 -d site >/dev/null 2>&1 &)
pgrep -x Xvfb >/dev/null || (Xvfb :99 -screen 0 1920x1080x24 -nocursor >/dev/null 2>&1 &)
sleep 1.5; export DISPLAY=:99
ffmpeg -y -loglevel error -f x11grab -draw_mouse 0 -framerate 30 -video_size 1920x1080 -i :99 -c:v libx264 -preset ultrafast -crf 14 -pix_fmt yuv420p build/raw.mp4 & FF=$!
sleep 0.3; T=$(date +%s%3N)
node grabar.js build/marcas.json; RC=$?
sleep 0.5; kill -INT $FF; wait $FF
echo "{\"offset\": $(( T - $(stat -c %Y build/raw.mp4) ))}" >/dev/null
exit $RC
