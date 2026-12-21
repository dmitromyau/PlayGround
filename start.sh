#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
PROJECT_DIR="$PWD"
OUTPUT="$PROJECT_DIR/dist"
PORT="${PORT:-3000}"
OPENCODE_WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"

# Build only when needed, but always ensure the static output is complete.
build_needed=false
for asset in index.html styles.css game.js; do
  if [[ ! -f "$OUTPUT/$asset" ]] || [[ "$asset" -nt "$OUTPUT/$asset" ]]; then
    build_needed=true
  fi
done

if [[ "$build_needed" == true ]]; then
  /usr/bin/time -p mkdir -p "$OUTPUT"
  /usr/bin/time -p cp index.html styles.css game.js "$OUTPUT/"
fi

# Package metadata belongs in the worker directory, never in source or dist.
/usr/bin/time -p mkdir -p "$OPENCODE_WEB_DIR"
PROJECT_DIR="$PROJECT_DIR" OUTPUT="$OUTPUT" OPENCODE_WEB_DIR="$OPENCODE_WEB_DIR" /usr/bin/time -p node -e 'const fs=require("fs"); const project=process.env.PROJECT_DIR; const output=process.env.OUTPUT; fs.writeFileSync(process.env.OPENCODE_WEB_DIR+"/deployment-output.json", JSON.stringify({project,directory:output},null,2)+"\n")'

printf 'Static output: %s\n' "$OUTPUT"
PORT="$PORT" STATIC_DIR="$OUTPUT" /usr/bin/time -p node "$PROJECT_DIR/server.mjs"
