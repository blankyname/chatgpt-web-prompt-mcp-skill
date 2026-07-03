#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HERMES_HOME="${HERMES_HOME:-$HOME/.hermes}"
mkdir -p "$HERMES_HOME/chatgpt-web-prompt-mcp" "$HERMES_HOME/scripts" "$HERMES_HOME/skills/automation/chatgpt-web-prompt-mcp"
rsync -a --delete --exclude node_modules "$ROOT/mcp/chatgpt-web-prompt-mcp/" "$HERMES_HOME/chatgpt-web-prompt-mcp/"
cp "$ROOT/mcp/hermes-image-compat/hermes_image_mcp.py" "$HERMES_HOME/scripts/hermes_image_mcp.py"
rsync -a --delete "$ROOT/skills/automation/chatgpt-web-prompt-mcp/" "$HERMES_HOME/skills/automation/chatgpt-web-prompt-mcp/"
chmod +x "$HERMES_HOME/scripts/hermes_image_mcp.py" "$HERMES_HOME/chatgpt-web-prompt-mcp/login.mjs"
cd "$HERMES_HOME/chatgpt-web-prompt-mcp"
npm install --no-audit --no-fund
npm run check
cat <<MSG

Installed ChatGPT Web prompt MCP bridge.

Start/login Chrome:
  cd "$HERMES_HOME/chatgpt-web-prompt-mcp" && npm run login

Claude Code preferred MCP:
  claude mcp add chatgpt-web-prompt -- node "$HERMES_HOME/chatgpt-web-prompt-mcp/server.mjs"

Optional legacy compatibility:
  claude mcp add hermes-image -- python "$HERMES_HOME/scripts/hermes_image_mcp.py"
MSG
