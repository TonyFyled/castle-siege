#!/usr/bin/env bash
# frames/ + out/overlay.ass + out/mix.wav -> out/agi-by-tuesday.mp4
set -euo pipefail; cd "$(dirname "$0")/.."
python3 tools/subs.py
n=$(ls frames/*.png | wc -l); want=$(node -p "JSON.parse(require('fs').readFileSync('out/timeline.json')).frames")
[ "$n" = "$want" ] || { echo "have $n frames, need $want"; exit 1; }
ffmpeg -v error -stats -y -framerate 30 -start_number 0 -i frames/%05d.png -i out/mix.wav \
  -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,ass=out/overlay.ass:fontsdir=fonts" \
  -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -r 30 -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 192k -ar 48000 -movflags +faststart -metadata title="AGI by Tuesday" out/agi-by-tuesday.mp4
ffprobe -v error -show_entries stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_frames,duration,sample_rate,channels,bit_rate -show_entries format=duration,size -of default=nw=1 out/agi-by-tuesday.mp4
