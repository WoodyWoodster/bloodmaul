#!/bin/sh
# Build the game and its server: Blood source to WebAssembly, then the game into the one script
# the page loads.
set -eu
cd "$(dirname "$0")"
blood build maul.web.main -o out.wasm --emit cdylib --target wasm32-unknown-unknown
{ printf "// Built by build.sh from src/*.blood. The whole game, as WebAssembly.\nexport const WASM = '"; base64 -w0 out.wasm; printf "';\n"; } > web/wasm.js
blood build maul.judge.main -o server/judge.wasm --emit cdylib --target wasm32-unknown-unknown
blood build live.main -o server/room.wasm --emit cdylib --target wasm32-unknown-unknown
chmod 644 server/room.wasm server/judge.wasm

# The soundtrack, the one thing here that was recorded.
if [ -f sound/track.m4a ]; then { printf "// Built by build.sh from sound/track.m4a.\nexport const TRACK = '"; base64 -w0 sound/track.m4a; printf "';\n"; } > web/track.js; fi
