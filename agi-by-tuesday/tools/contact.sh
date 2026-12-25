#!/usr/bin/env bash
# Contact sheets from the finished file: one frame every 5 s (2 sheets, 18 each) -> out/contact_1.png, out/contact_2.png
set -euo pipefail; cd "$(dirname "$0")/.."; f=${1:-out/agi-by-tuesday.mp4}; o=${2:-out/contact}
sheet(){ ffmpeg -v error -y -ss "$1" -t 90 -copyts -i "$f" -vf "select='isnan(prev_selected_t)+gte(t-prev_selected_t\,4.999)',scale=640:-2,drawtext=text='%{pts\:hms}':x=10:y=8:fontsize=22:fontcolor=yellow:box=1:boxcolor=black@0.5,tile=3x6:padding=4" -fps_mode vfr -frames:v 1 "$o"_$2.png; }
sheet 0 1 & sheet 90 2 & wait; ls -la "$o"_*.png
