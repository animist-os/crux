# Bootstrap codex/gemini CLIs inside the Cowork sandbox.
# Installs are per-session (the VM resets), so source this in the SAME bash
# call as the shell-out — bash calls don't share env:
#   . "$(dirname "$0")/bootstrap-sandbox.sh" && codex exec "..."
# Keys are read from .secrets/sandbox.env at the repo root (gitignored).
# CLI versions and models are pinned in scripts/models.env. After this file is
# sourced, plain `codex exec` and `gemini -p` use the pinned models: the choice
# is in $CODEX_MODEL and $GEMINI_MODEL. scripts/refresh-models.sh shows what
# each key can reach.
#
# Everything installs under /tmp: the /sessions volume is shared and often
# nearly full, and a full disk makes npm silently skip the platform-specific
# optionalDependency that contains codex's native binary ("missing arm64
# build"). /tmp lives on the root volume with far more headroom.

# Namespace by uid: /tmp is shared and same-named dirs from other users
# (root, nobody) are unwritable to us.
_fable_tmp="/tmp/fable-$(id -u)"
export NPM_CONFIG_PREFIX="$_fable_tmp/npm-global"
export npm_config_cache="$_fable_tmp/npm-cache"
export CODEX_HOME="$_fable_tmp/codex-home"  # keeps codex auth + tmp off /sessions
export PATH="$NPM_CONFIG_PREFIX/bin:$PATH"
export GEMINI_CLI_HOME="$_fable_tmp/gemini-home"  # gemini writes ~/.gemini; /sessions is often full
export GEMINI_CLI_TRUST_WORKSPACE=true  # headless sandbox — no interactive trust prompt
mkdir -p "$NPM_CONFIG_PREFIX" "$npm_config_cache" "$CODEX_HOME" "$GEMINI_CLI_HOME"

_here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Pins. Without them a new CLI release moves the default model with no warning.
CODEX_CLI_VERSION=""; GEMINI_CLI_VERSION=""; CODEX_MODELS=""; CODEX_EFFORT=""; GEMINI_MODELS=""
if [ -f "$_here/models.env" ]; then
  . "$_here/models.env"
else
  echo "WARN: $_here/models.env not found — CLI versions and models are not pinned." >&2
fi

# True when the installed CLI is the pinned version (any version when no pin).
_fable_codex_ok() { codex --version 2>/dev/null | grep -qF "codex-cli $CODEX_CLI_VERSION"; }
_fable_gemini_ok() {
  command -v gemini >/dev/null 2>&1 || return 1
  [ -z "$GEMINI_CLI_VERSION" ] || gemini --version 2>/dev/null | grep -qxF "$GEMINI_CLI_VERSION"
}
_fable_codex_pkg="@openai/codex${CODEX_CLI_VERSION:+@$CODEX_CLI_VERSION}"

_fable_codex_ok || npm i -g "$_fable_codex_pkg" --silent >/dev/null 2>&1
_fable_gemini_ok || npm i -g "@google/gemini-cli${GEMINI_CLI_VERSION:+@$GEMINI_CLI_VERSION}" --silent >/dev/null 2>&1

# Health check: the sandbox egress proxy flakily corrupts the large native-
# binary tarball (ERR_SSL_CIPHER_OPERATION_FAILED), leaving a codex wrapper
# that can't run ("missing arm64 build"). Clean-reinstall up to 4 times —
# retries usually get a clean download — then fail LOUDLY.
_tries=0
until _fable_codex_ok || [ "$_tries" -ge 4 ]; do
  _tries=$((_tries + 1))
  rm -rf "$NPM_CONFIG_PREFIX/lib/node_modules/@openai"
  npm cache clean --force >/dev/null 2>&1
  npm i -g "$_fable_codex_pkg" --silent >/dev/null 2>&1
done
if ! _fable_codex_ok; then
  echo "ERROR: could not install a working $_fable_codex_pkg in this sandbox (likely" >&2
  echo "disk-full during install, check 'df -h /tmp'; or a bad CODEX_CLI_VERSION in" >&2
  echo "scripts/models.env). Per CLAUDE.md §2, substitute a fresh-context" >&2
  echo "Sonnet agent for external review and log the substitution in docs/shell-out.log." >&2
  BOOTSTRAP_CODEX_OK=0
else
  BOOTSTRAP_CODEX_OK=1
fi

_secrets="$_here/../.secrets/sandbox.env"
if [ -f "$_secrets" ]; then
  set -a; . "$_secrets"; set +a
  # codex ignores OPENAI_API_KEY from env; it must be registered with codex login.
  # Register on every bootstrap. `codex login status` only reports that a key is
  # stored, not that it is the key in sandbox.env, so a stale key passes it.
  if [ "$BOOTSTRAP_CODEX_OK" = 1 ]; then
    if [ -z "${OPENAI_API_KEY:-}" ]; then
      echo "WARN: OPENAI_API_KEY is empty in $_secrets; codex is unauthenticated." >&2
    elif ! printenv OPENAI_API_KEY | codex login --with-api-key >/dev/null 2>&1; then
      echo "WARN: codex login failed; codex is unauthenticated." >&2
    fi
  fi
else
  echo "WARN: $_secrets not found — CLIs installed but unauthenticated." >&2
fi

# Model preflight. Listing models is free, so check on every bootstrap that the
# key can reach a pinned model, and take the first one that it can.
# $1 = preference list, $2 = text that precedes a model id in the listing, $3 = the listing.
_fable_pick() {
  for _m in $1; do
    case "$3" in *"\"$2$_m\""*) printf '%s' "$_m"; return 0 ;; esac
  done
  return 1
}

CODEX_MODEL=""
if [ "$BOOTSTRAP_CODEX_OK" = 1 ] && [ -n "$CODEX_MODELS" ]; then
  _list="$(printf 'header = "Authorization: Bearer %s"\n' "${OPENAI_API_KEY:-}" \
    | curl -sS -m 20 -K - https://api.openai.com/v1/models 2>/dev/null)"
  case "$_list" in
    *'"data"'*)
      if CODEX_MODEL="$(_fable_pick "$CODEX_MODELS" "" "$_list")"; then
        [ "$CODEX_MODEL" = "${CODEX_MODELS%% *}" ] || \
          echo "NOTE: codex uses $CODEX_MODEL; the key cannot reach the first choice ${CODEX_MODELS%% *}." >&2
      else
        echo "ERROR: the OpenAI key can reach none of CODEX_MODELS ($CODEX_MODELS)." >&2
        echo "Run scripts/refresh-models.sh and update scripts/models.env. Until then," >&2
        echo "substitute a fresh-context Sonnet agent and log it in docs/shell-out.log." >&2
        BOOTSTRAP_CODEX_OK=0
      fi ;;
    *)
      CODEX_MODEL="${CODEX_MODELS%% *}"
      echo "WARN: could not list OpenAI models (bad key or no network); codex uses $CODEX_MODEL unchecked." >&2 ;;
  esac
  # CODEX_HOME belongs to this script, so its config.toml sets the default model and effort.
  [ -n "$CODEX_MODEL" ] && printf 'model = "%s"\n' "$CODEX_MODEL" > "$CODEX_HOME/config.toml"
  [ -n "$CODEX_MODEL" ] && [ -n "$CODEX_EFFORT" ] && \
    printf 'model_reasoning_effort = "%s"\n' "$CODEX_EFFORT" >> "$CODEX_HOME/config.toml"
fi
[ -n "$CODEX_MODEL" ] || rm -f "$CODEX_HOME/config.toml"  # no stale pin from an earlier bootstrap
export CODEX_MODEL

unset GEMINI_MODEL; _fable_gemini_model=cli-default
if [ -n "$GEMINI_MODELS" ]; then
  _list="$(printf 'header = "x-goog-api-key: %s"\n' "${GEMINI_API_KEY:-}" \
    | curl -sS -m 20 -K - "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000" 2>/dev/null)"
  case "$_list" in
    *'"models"'*)
      if GEMINI_MODEL="$(_fable_pick "$GEMINI_MODELS" "models/" "$_list")"; then
        [ "$GEMINI_MODEL" = "${GEMINI_MODELS%% *}" ] || \
          echo "NOTE: gemini uses $GEMINI_MODEL; the key cannot reach the first choice ${GEMINI_MODELS%% *}." >&2
        export GEMINI_MODEL  # the gemini CLI reads its default model from this
      else
        unset GEMINI_MODEL; _fable_gemini_model=NONE
        echo "ERROR: the Gemini key can reach none of GEMINI_MODELS ($GEMINI_MODELS)." >&2
        echo "Run scripts/refresh-models.sh and update scripts/models.env. Do not use gemini until then." >&2
      fi ;;
    *)
      export GEMINI_MODEL="${GEMINI_MODELS%% *}"
      echo "WARN: could not list Gemini models (bad key or no network); gemini uses $GEMINI_MODEL unchecked." >&2 ;;
  esac
fi
unset _list _m

[ "$BOOTSTRAP_CODEX_OK" = 1 ] && echo "$(codex --version 2>/dev/null | head -1) model=${CODEX_MODEL:-cli-default} effort=${CODEX_EFFORT:-model-default}"
_fable_gemini_ok && echo "gemini-cli $(gemini --version 2>/dev/null | tail -1) model=${GEMINI_MODEL:-$_fable_gemini_model}"
