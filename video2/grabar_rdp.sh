#!/bin/bash
# Graba SalaRDP en build/rdp_raw.mp4
cd "$(dirname "$0")"; mkdir -p build
pgrep -x Xvfb >/dev/null || (Xvfb :99 -screen 0 1920x1080x24 -nocursor >/dev/null 2>&1 &)
sleep 1; export DISPLAY=:99
ffmpeg -y -loglevel error -f x11grab -draw_mouse 0 -framerate 30 -video_size 1920x1080 -i :99 -c:v libx264 -preset ultrafast -crf 14 -pix_fmt yuv420p build/rdp_raw.mp4 & FF=$!
sleep 0.3; node grabar_rdp.js; RC=$?; sleep 0.5; kill -INT $FF; wait $FF; exit $RC
