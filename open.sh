#!/bin/sh
# Fallback when you can't run the studio: print a strudel.cc link with a song preloaded.
# Usage: ./open.sh songs/night-bus/v001.js
# (No live updates, layer cards or saving: paste your changes back into the file yourself.)
[ -f "$1" ] || { echo "usage: ./open.sh songs/<song>/vNNN.js" >&2; exit 1; }
python3 -c 'import base64,sys,urllib.parse; c=open(sys.argv[1],"rb").read(); print("https://strudel.cc/#"+urllib.parse.quote(base64.b64encode(c).decode(),safe=""))' "$1"
