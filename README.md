# ChatGPT Web Prompt MCP Skill

A shareable Hermes/Claude skill + MCP bridge for forwarding image-generation prompts to **ChatGPT Web in a real Chrome window**.

It is designed for workflows where another agent (Claude Code, Hermes, etc.) should:

- submit image prompts to ChatGPT Web;
- upload local reference images;
- use preset composition hints (`poster`, `square`, `story`, etc.);
- fetch the latest generated images back from the ChatGPT page and save them locally;
- avoid scraping credentials or bypassing login/CAPTCHA/subscription limits.

This repo contains:

```text
skills/automation/chatgpt-web-prompt-mcp/   Hermes skill documentation
mcp/chatgpt-web-prompt-mcp/                 Preferred Node MCP server
mcp/hermes-image-compat/                    Optional legacy Python hermes-image wrapper
scripts/install-local.sh                    Local installer
```

## Safety / assumptions

- You log into ChatGPT yourself in Chrome.
- The bridge does not bypass CAPTCHA, login, rate limits, safety checks, or subscriptions.
- The bridge talks to a Chrome instance you explicitly start with CDP on `127.0.0.1:9222`.
- Reference images are local file paths readable by the OS user running Chrome.

## Quick install

```bash
git clone https://github.com/<owner>/chatgpt-web-prompt-mcp-skill.git
cd chatgpt-web-prompt-mcp-skill
./scripts/install-local.sh
```

Then start Chrome/CDP and log into ChatGPT:

```bash
cd ~/.hermes/chatgpt-web-prompt-mcp
npm run login
```

Keep the Chrome window open.

## Claude Code setup

Preferred MCP server:

```bash
claude mcp add chatgpt-web-prompt \
  -- node ~/.hermes/chatgpt-web-prompt-mcp/server.mjs
```

Tools exposed:

```text
submit_image_prompt
get_latest_generated_images
download_latest_generated_images
```

Example tool call:

```json
{
  "prompt": "Create a sticker character in this brand style.",
  "preset": "square",
  "reference_image_paths": ["/absolute/path/to/reference.png"],
  "submit": true
}
```

After generation finishes in ChatGPT Web:

```json
{
  "max_images": 4,
  "include_image_content": true,
  "save": true,
  "save_dir": "~/Downloads/chatgpt-images"
}
```

using `get_latest_generated_images`.

## Optional legacy `hermes-image` compatibility

If you already have Claude configured with a `hermes-image` MCP server, install the compatibility wrapper:

```bash
claude mcp add hermes-image \
  -- python ~/.hermes/scripts/hermes_image_mcp.py
```

It exposes:

```text
generate_image
image_backend_status
submit_image_prompt
get_latest_generated_images
download_latest_generated_images
```

For the original Hermes `generate_image` tool, set:

```bash
export HERMES_AGENT_REPO="$HOME/.hermes/hermes-agent"
export HERMES_HOME="$HOME/.hermes"
```

or adjust those paths for your Hermes install.

## Troubleshooting

If Claude says it cannot see updated tools:

1. Fully restart Claude Code. MCP tools are loaded/cached when the stdio server starts.
2. Kill stale server processes if necessary.
3. If Claude was launched with `--allowed-tools`, explicitly allow the MCP tools.
4. Run `npm run check` in `~/.hermes/chatgpt-web-prompt-mcp`.
5. Confirm Chrome is open through `npm run login` and logged into ChatGPT.

See `skills/automation/chatgpt-web-prompt-mcp/references/claude-code-visibility.md` for details.
