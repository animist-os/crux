#!/usr/bin/env bash
# Show which models each key can reach, next to the pins in scripts/models.env.
# Run it before you edit the pins, or on a schedule to catch drift.
# Usage: scripts/refresh-models.sh          (Mac or Cowork sandbox; needs curl and python3)
# Reads keys from .secrets/sandbox.env. Listing models is free: it makes no model calls.
# Exit status: 0 = each CLI has a reachable choice, 1 = action needed
# or a check could not run.
set -uo pipefail

SOURCE="${BASH_SOURCE[0]}"
while [ -L "$SOURCE" ]; do
  DIR="$(cd "$(dirname "$SOURCE")" && pwd)"
  SOURCE="$(readlink "$SOURCE")"
  case "$SOURCE" in /*) ;; *) SOURCE="$DIR/$SOURCE" ;; esac
done
HERE="$(cd "$(dirname "$SOURCE")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"

CODEX_CLI_VERSION=""; GEMINI_CLI_VERSION=""; CODEX_MODELS=""; GEMINI_MODELS=""
[ -f "$HERE/models.env" ] && . "$HERE/models.env" || echo "WARN: $HERE/models.env not found: nothing is pinned." >&2
if [ -f "$ROOT/.secrets/sandbox.env" ]; then
  set -a; . "$ROOT/.secrets/sandbox.env"; set +a
else
  echo "WARN: $ROOT/.secrets/sandbox.env not found: no keys." >&2
fi
status=0

latest() { npm view "$1" version 2>/dev/null || echo "unknown"; }
echo "== CLI pins"
echo "  codex   pinned ${CODEX_CLI_VERSION:-none}   latest on npm $(latest @openai/codex)"
echo "  gemini  pinned ${GEMINI_CLI_VERSION:-none}   latest on npm $(latest @google/gemini-cli)"

# report <provider> <pin variable> <pins> <kind>   (the model listing arrives on stdin)
report() {
  PINS="$3" python3 -c '
import sys, json, os, datetime
provider, var, kind = sys.argv[1], sys.argv[2], sys.argv[3]
pins = os.environ["PINS"].split()
try:
    d = json.load(sys.stdin)
except Exception:
    d = {}
if kind == "openai":
    rows = sorted(d.get("data", []), key=lambda m: -m.get("created", 0))
    ids = [m["id"] for m in rows]
    lines = ["%s  %s" % (datetime.date.fromtimestamp(m.get("created", 0)), m["id"]) for m in rows]
else:
    rows = [m for m in d.get("models", []) if "generateContent" in m.get("supportedGenerationMethods", [])]
    ids = [m["name"].split("/")[-1] for m in rows]
    lines = ids
print("\n== %s" % provider)
if not ids:
    print("  could not list models (bad key, no key, or no network): %s" % str(d)[:160])
    sys.exit(2)
print("  %s:" % var)
used = None
for p in pins:
    ok = p in ids
    if ok and used is None:
        used = p
    print("    %-22s %s" % (p, ("reachable  <- in use" if used == p else "reachable") if ok else "NOT reachable"))
if not pins:
    print("    (no pins: the CLI default applies)")
print("  reachable with this key (%d):" % len(ids))
for l in lines:
    print("    " + l)
sys.exit(0 if (used or not pins) else 1)
' "$1" "$2" "$4"
}

printf 'header = "Authorization: Bearer %s"\n' "${OPENAI_API_KEY:-}" \
  | curl -sS -m 30 -K - https://api.openai.com/v1/models 2>/dev/null \
  | report "OpenAI (codex)" CODEX_MODELS "$CODEX_MODELS" openai || status=1

# The codex CLI keeps its own catalog. A model that is here but not reachable
# above needs access on the OpenAI project, not a change in models.env.
for c in "${CODEX_HOME:-}" "/tmp/fable-$(id -u)/codex-home" "$HOME/.codex"; do
  [ -n "$c" ] && [ -f "$c/models_cache.json" ] || continue
  python3 -c '
import sys, json
d = json.load(open(sys.argv[1]))
ms = d.get("models", []) if isinstance(d, dict) else d
print("  codex CLI catalog (%s):" % sys.argv[1])
print("    " + " ".join(m.get("slug", "?") for m in ms if m.get("visibility") != "hide"))
' "$c/models_cache.json" 2>/dev/null
  break
done

printf 'header = "x-goog-api-key: %s"\n' "${GEMINI_API_KEY:-}" \
  | curl -sS -m 30 -K - "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000" 2>/dev/null \
  | report "Gemini" GEMINI_MODELS "$GEMINI_MODELS" gemini || status=1

echo ""
[ "$status" = 0 ] && echo "OK: each CLI has a reachable choice." \
  || echo "ACTION: check keys, connectivity and CLI pins in scripts/models.env."
exit "$status"
