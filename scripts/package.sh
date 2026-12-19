#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

TAG="${1:-}"
if [[ -z "$TAG" ]]; then
  VERSION="$(node --input-type=module -e "import { readFileSync } from 'node:fs'; console.log(JSON.parse(readFileSync('manifest.json','utf8')).version)")"
  TAG="v${VERSION}"
fi

OUT_DIR="$ROOT/dist"
STAGE="$(mktemp -d)"
ZIP_NAME="fb-marketplace-deal-checker-${TAG}.zip"

cleanup() { rm -rf "$STAGE"; }
trap cleanup EXIT

RUNTIME_FILES=(
  manifest.json
  background.js
  pricing.js
  llm_providers.js
  html.js
  listing_extract.js
  content_script.js
  popup.html
  popup.js
  options.html
  options.js
  styles.css
  icon16.png
  icon48.png
  icon128.png
)

mkdir -p "$OUT_DIR" "$STAGE/fb-marketplace-deal-checker"
for file in "${RUNTIME_FILES[@]}"; do
  if [[ ! -f "$ROOT/$file" ]]; then
    echo "Missing runtime file: $file" >&2
    exit 1
  fi
  cp "$ROOT/$file" "$STAGE/fb-marketplace-deal-checker/$file"
done

rm -f "$OUT_DIR/$ZIP_NAME"
(
  cd "$STAGE"
  zip -r "$OUT_DIR/$ZIP_NAME" fb-marketplace-deal-checker >/dev/null
)

echo "Wrote $OUT_DIR/$ZIP_NAME"
unzip -l "$OUT_DIR/$ZIP_NAME"
