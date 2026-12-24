#!/bin/sh
# Build the game: Blood source to WebAssembly, then into the one script the page loads.
set -eu
cd "$(dirname "$0")"
blood build maul.web.main -o out.wasm --emit cdylib --target wasm32-unknown-unknown
{ printf "// Built by build.sh from src/*.blood. The whole game, as WebAssembly.\nexport const WASM = '"; base64 -w0 out.wasm; printf "';\n"; } > web/wasm.js
