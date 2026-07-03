# Claude Code visibility and compatibility notes

This bridge has two Claude-facing MCP server names that can be present in different sessions:

- `chatgpt-web-prompt` — preferred Node MCP server at `~/.hermes/chatgpt-web-prompt-mcp/server.mjs`.
- `hermes-image` — legacy Python compatibility bridge at `~/.hermes/scripts/hermes_image_mcp.py`.

Both should expose ChatGPT Web prompt/reference/result tools:

```text
submit_image_prompt
get_latest_generated_images
download_latest_generated_images
```

The legacy `hermes-image` also exposes:

```text
generate_image
image_backend_status
```

## Why Claude says it cannot see new tools

Claude Code snapshots MCP tool schemas when it starts the MCP stdio server. Editing `server.mjs` or `hermes_image_mcp.py` does not change a running Claude session. Fully restart Claude Code and kill stale MCP subprocesses if needed.

Another common cause is `--allowed-tools`: if Claude was launched with an explicit allowlist that only names old tools or another server (for example `computer-use`), new MCP tools are hidden even when the server exposes them.

## Allowlist names

Preferred server:

```text
mcp__chatgpt-web-prompt__submit_image_prompt
mcp__chatgpt-web-prompt__get_latest_generated_images
mcp__chatgpt-web-prompt__download_latest_generated_images
```

Legacy compatibility server:

```text
mcp__hermes-image__generate_image
mcp__hermes-image__image_backend_status
mcp__hermes-image__submit_image_prompt
mcp__hermes-image__get_latest_generated_images
mcp__hermes-image__download_latest_generated_images
```

## Smoke-test pattern

Use an MCP `initialize` + `tools/list` smoke test against the server command to verify the server itself before blaming Claude. Expected current `hermes-image` tools:

```text
generate_image
image_backend_status
submit_image_prompt
get_latest_generated_images
download_latest_generated_images
```
