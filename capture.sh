#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

: "${CAPTURE_URL:?Set CAPTURE_URL to the preview URL}" 
: "${CAPTURE_DIR:?Set CAPTURE_DIR to an output directory outside the project}"

# Do not let shell wrapper errors masquerade as browser/rendering defects.
RUNTIME_DIR="${RUNTIME_DIR:-/home/runner/work/_temp/omgithub-runtime}"

if [[ ! -f "$RUNTIME_DIR/scripts/default-capture.mjs" ]]; then
  echo "Capture infrastructure missing: $RUNTIME_DIR/scripts/default-capture.mjs" >&2
  exit 75
fi

/usr/bin/time -p mkdir -p "$CAPTURE_DIR"

set +e
/usr/bin/time -p env CAPTURE_URL="$CAPTURE_URL" CAPTURE_DIR="$CAPTURE_DIR" RUNTIME_DIR="$RUNTIME_DIR" node "$RUNTIME_DIR/scripts/default-capture.mjs"
status=$?
set -e

exit "$status"
