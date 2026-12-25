#!/bin/bash
# Installs the OpenSpec CLI in Claude Code cloud sessions. The OpenSpec skills in
# .claude/skills call it; locally, install it once with
# `npm install -g @fission-ai/openspec@2`.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

if [[ "$(openspec --version 2>/dev/null || true)" != 2.* ]]; then
  npm install -g --no-fund --no-audit @fission-ai/openspec@2 >&2
fi

# No anonymous usage statistics from agent sessions.
if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  echo 'export OPENSPEC_TELEMETRY=0' >> "$CLAUDE_ENV_FILE"
fi
