#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$PWD"
OUTPUT="$ROOT/dist"
/usr/bin/time -p mkdir -p "$OUTPUT"
/usr/bin/time -p cp index.html styles.css game.js "$OUTPUT/"
/usr/bin/time -p node -e 'const fs=require("fs"); fs.writeFileSync("deployment-output.json", JSON.stringify({ directory: process.cwd()+"/dist" }, null, 2)+"\n")'
printf 'Static output: %s\n' "$OUTPUT"
PORT="${PORT:-3000}" STATIC_DIR="$OUTPUT" /usr/bin/time -p node "$ROOT/server.mjs"
