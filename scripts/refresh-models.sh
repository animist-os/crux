#!/usr/bin/env bash
# Show which models each key can reach, next to the pins in scripts/models.env.
# Also compares the roster in CLAUDE.md with the current Claude models, and lists
# model versions that are written outside the roster.
# Run it before you edit the pins, or on a schedule to catch drift.
# Usage: scripts/refresh-models.sh          (Mac or Cowork sandbox; needs curl and python3)
# Reads keys from .secrets/sandbox.env. Listing models is free: it makes no model calls.
# Exit status: 0 = pins are reachable and no newer Claude model was found, 1 = action needed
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
echo "== Claude roster (CLAUDE.md section 1)"
# With a key, ask the API. Without one, read the public models page.
if [ -n "${ANTHROPIC_API_KEY:-}" ]; then
  _claude_src="the API"
  _claude="$(printf 'header = "x-api-key: %s"\nheader = "anthropic-version: 2023-06-01"\n' "$ANTHROPIC_API_KEY" \
    | curl -sS -m 30 -K - "https://api.anthropic.com/v1/models?limit=100" 2>/dev/null)"
else
  _claude_src="the public models page"
  _claude="$(curl -sSL -m 30 https://platform.claude.com/docs/en/about-claude/models/overview.md 2>/dev/null)"
fi
printf '%s' "$_claude" | python3 -c '
import re, sys, glob, os
root, src = sys.argv[1], sys.argv[2]
ID = re.compile(r"claude-(opus|fable|sonnet|haiku)-(\d{1,2})(?:-(\d{1,2}))?(?!\d)")
def ids(text):
    best = {}
    for fam, a, b in ID.findall(text):
        v = (int(a), int(b or 0))
        best[fam] = max(best.get(fam, v), v)
    return best
path = os.path.join(root, "CLAUDE.md")
core = open(path).read() if os.path.exists(path) else ""
core = core.split("FABLE-CORE END")[0]
if "### Roster" not in core:
    print("  no roster found in %s" % path); sys.exit(1)
before, rest = core.split("### Roster", 1)
roster, after = rest.split("\n### ", 1)
have, live, stale = ids(roster), ids(sys.stdin.read()), False
show = lambda v: "%d.%d" % v
if not live:
    print("  could not read the current models from %s: roster not checked" % src); stale = True
else:
    print("  current models from %s:" % src)
    for fam in sorted(set(have) | set(live)):
        h, l = have.get(fam), live.get(fam)
        if h and l and l > h: note = "NEWER MODEL AVAILABLE: %s" % show(l); stale = True
        elif h and l: note = "current"
        elif h: note = "not listed by %s" % src
        else: note = "NOT IN ROSTER: %s" % show(l); stale = True
        print("    %-8s roster %-6s %s" % (fam, show(h) if h else "none", note))
# Versions outside the roster go stale without notice. Maintainer comments are exempt.
VER = re.compile(r"(?:Opus|Fable|Sonnet|Haiku|Gemini) \d[\w.]*|(?:claude-(?:opus|fable|sonnet|haiku)|gemini)-\d[\w.-]*")
strip = lambda s: re.sub(r"<!--.*?-->", "", s, flags=re.S)
texts = [("CLAUDE.md", before + after)]
for pat in (".claude/agents/*.md", ".claude/skills/*/SKILL.md"):
    texts += [(os.path.relpath(f, root), open(f).read()) for f in sorted(glob.glob(os.path.join(root, pat)))]
hits = [(n, m) for n, s in texts for m in VER.findall(strip(s))]
for n, m in hits:
    print("  WARN: version outside the roster: %s in %s" % (m, n))
if not hits:
    print("  no model versions outside the roster")
sys.exit(1 if stale else 0)
' "$ROOT" "$_claude_src" || status=1

echo ""
[ "$status" = 0 ] && echo "OK: pins are reachable and no newer Claude model was found." \
  || echo "ACTION: see above. CLI pins are in scripts/models.env; the Claude roster is in the Fable Tools master CLAUDE.md."
exit "$status"
