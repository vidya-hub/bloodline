#!/bin/sh
# Builds game.wasm from Blood, then packs dist/ (a folder and one self-contained file).
set -eu
cd "$(dirname "$0")"
PATH="$HOME/.blood/bin:$PATH:/opt/homebrew/opt/lld@22/bin:/opt/homebrew/opt/lld/bin"
command -v blood >/dev/null || { echo "Blood is not installed (expected ~/.blood/bin/blood)"; exit 1; }
command -v wasm-ld >/dev/null || { echo "wasm-ld is missing: brew install lld"; exit 1; }
mkdir -p dist
(cd game && blood check . && blood build game --cdylib --target wasm32-unknown-unknown -o ../dist/game.wasm)
cp web/index.html web/main.js dist/
python3 - <<'PY'
import base64, hashlib
html=open('web/index.html').read()
js=open('web/main.js').read().replace('</script','<\\/script')
wasm=base64.b64encode(open('dist/game.wasm','rb').read()).decode()
tag='<script type="module" src="main.js"></script>'
assert tag in html
open('dist/bloodline.html','w').write(html.replace(tag,'<script>window.GAME_WASM="'+wasm+'"</script>\n<script type="module">\n'+js+'\n</script>'))
# Version the parts, so a browser can never mix an old script with a new game.
v=hashlib.sha256((js+wasm).encode()).hexdigest()[:10]
open('dist/index.html','w').write(html.replace('src="main.js"','src="main.js?v='+v+'"'))
open('dist/main.js','w').write(open('web/main.js').read().replace("fetch('game.wasm')","fetch('game.wasm?v="+v+"')"))
PY
ls -lh dist
