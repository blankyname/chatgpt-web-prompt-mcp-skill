<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="ChatGPT Web Prompt MCP relays prompts and reference images through local CDP into a real Chrome ChatGPT session, then collects generated image files.">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> · <a href="#the-handoff-loop">Workflow</a> · <a href="#mcp-tools">Tools</a> · <a href="#safety-boundary">Safety</a> · <a href="#troubleshooting">Troubleshooting</a>
</p>

# ChatGPT Web Prompt MCP

A local **MCP bridge** for agents that need to hand off image prompts and local reference files to an already-open **ChatGPT Web** session in real Chrome.

It is for the awkward but common gap between *“my agent has a good image brief”* and *“the image workflow lives in my logged-in browser.”* The bridge forwards the brief through local Chrome DevTools Protocol (CDP), then can collect the latest generated images back to disk.

> **Not an unofficial API.** You control the browser, login, account, subscription, and every generation in the visible ChatGPT Web UI.

## What you get

| Need | Bridge capability |
| --- | --- |
| Send a text-to-image brief | `submit_image_prompt` forwards it into ChatGPT Web. |
| Keep a visual direction on track | Upload local reference image files before submitting. |
| Choose an intended composition | Use a `preset` such as `poster`, `story`, `square`, or `product`. |
| Review what ChatGPT created | Return the latest visible large images as MCP image content. |
| Keep files locally | Save the latest images into a directory you choose. |
| Keep existing Claude Code setups alive | Optional `hermes-image` compatibility wrapper. |

## The handoff loop

<p align="center">
  <img src="./assets/readme/workflow.svg" width="100%" alt="Three-step handoff: pack a prompt and references, generate in real Chrome through CDP, then collect generated image files locally.">
</p>

```text
agent brief + local references
           ↓
submit_image_prompt → real Chrome / ChatGPT Web
           ↓
get_latest_generated_images → inspect or save files
```

The implementation intentionally uses the **real Chrome UI** rather than extracting cookies, imitating API credentials, or bypassing account controls.

## Quick start

### 1. Install locally

```bash
git clone https://github.com/blankyname/chatgpt-web-prompt-mcp-skill.git
cd chatgpt-web-prompt-mcp-skill
./scripts/install-local.sh
```

The installer copies the Node MCP server, optional compatibility wrapper, and Hermes skill into `${HERMES_HOME:-$HOME/.hermes}`, installs Node dependencies, then runs syntax checks.

### 2. Open a CDP-enabled Chrome profile and log into ChatGPT

```bash
cd ~/.hermes/chatgpt-web-prompt-mcp
npm run login
```

Keep the opened Chrome window alive while using the MCP tools.

| Runtime default | Value |
| --- | --- |
| CDP endpoint | `http://127.0.0.1:9222` |
| Chrome profile | `~/chrome-chatgpt-debug` |
| Default Chrome executable | `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` |

The bundled login launcher is **macOS-first**. If Chrome is elsewhere, set `CHATGPT_WEB_CHROME_PATH`; you can also set `CHATGPT_WEB_CHROME_PROFILE` and `CHATGPT_WEB_CDP_ENDPOINT`.

### 3. Connect Claude Code

```bash
claude mcp add chatgpt-web-prompt \
  -- node ~/.hermes/chatgpt-web-prompt-mcp/server.mjs
```

Restart Claude Code after adding or changing an MCP server: its tool list is loaded when the stdio server starts.

### 4. Check the bridge

```bash
cd ~/.hermes/chatgpt-web-prompt-mcp
npm run check
npm run smoke
```

`npm run smoke` should list these three tools:

```text
submit_image_prompt
get_latest_generated_images
download_latest_generated_images
```

## MCP tools

### `submit_image_prompt`

Forwards a text prompt and optional local files to the ChatGPT Web composer. With `submit: true`, it presses Enter; with `submit: false`, it prepares the composer for a human review.

```json
{
  "prompt": "Create a tactile editorial poster of a solar-powered research station.",
  "preset": "poster",
  "reference_image_paths": ["/absolute/path/to/reference.png"],
  "submit": true
}
```

| Argument | Meaning |
| --- | --- |
| `prompt` | Required image prompt text. |
| `preset` | Preferred composition hint; overrides the basic aspect-ratio instruction. |
| `aspect_ratio` | Backward-compatible fallback: `landscape`, `square`, or `portrait`. |
| `reference_image_paths` | Optional absolute local file paths readable by the OS user running Chrome. |
| `submit` | `true` submits; `false` only prepares the prompt. |
| `prefix` | Prepended instruction; defaults to `Generate an image from this prompt.` |
| `cdp_endpoint` | Defaults to `http://127.0.0.1:9222`. |

Available presets:

```text
landscape, square, portrait, widescreen, ultrawide, story, poster,
book_cover, banner, profile, thumbnail, product
```

### `get_latest_generated_images`

Collects the latest large images visible in the ChatGPT Web tab. It can return MCP image content for visual inspection and save files at the same time.

```json
{
  "max_images": 4,
  "include_image_content": true,
  "save": true,
  "save_dir": "~/Downloads/chatgpt-images"
}
```

### `download_latest_generated_images`

A file-only version when the agent does not need the image bytes in its current response.

```json
{
  "max_images": 4,
  "save_dir": "~/Downloads/chatgpt-images"
}
```

## Exact-prompt forwarding

If a user gives you a prompt they expect to be sent **verbatim**, do not silently add the default prefix or composition hint. The default wrapper can prepend `Generate an image from this prompt.` and preset-related language.

For an exact user-authored prompt:

1. Preserve the text and line breaks in a local `.txt` file.
2. Use absolute reference-image paths that Chrome can read.
3. Set `prefix` to an empty string and avoid a `preset` unless the user asked for one.
4. Submit through the real Chrome/CDP bridge and report the ChatGPT conversation URL, submission status, local reference path, and prompt character count.

## Hermes and Telegram

The included Hermes skill lives at:

```text
skills/automation/chatgpt-web-prompt-mcp/
```

After installation it is available under the MCP server config name:

```text
chatgpt_web_prompt
```

Expected Hermes tool after a new session or gateway restart:

```text
mcp_chatgpt_web_prompt_submit_image_prompt
```

Natural-language examples:

```text
Через chatgpt web prompt mcp отправь промпт: ... preset poster
Используй mcp_chatgpt_web_prompt_submit_image_prompt с reference_image_paths [...]
```

## Optional legacy compatibility

If an existing Claude Code workflow already uses the `hermes-image` MCP server, install the compatibility wrapper instead of changing that server name immediately:

```bash
claude mcp add hermes-image \
  -- python ~/.hermes/scripts/hermes_image_mcp.py
```

It exposes the original Hermes image backend calls alongside the ChatGPT Web bridge:

```text
generate_image
image_backend_status
submit_image_prompt
get_latest_generated_images
download_latest_generated_images
```

For the original Hermes `generate_image` path, set the local Hermes locations when they differ from the defaults:

```bash
export HERMES_AGENT_REPO="$HOME/.hermes/hermes-agent"
export HERMES_HOME="$HOME/.hermes"
```

## Repository map

```text
skills/automation/chatgpt-web-prompt-mcp/   Hermes usage guidance
mcp/chatgpt-web-prompt-mcp/                 Preferred Node MCP server
mcp/hermes-image-compat/                    Optional Python compatibility wrapper
scripts/install-local.sh                    Local installer
assets/readme/                              GitHub-safe README visuals
```

## Safety boundary

This project deliberately does **not**:

- scrape or export ChatGPT credentials;
- bypass login, CAPTCHA, subscription, safety checks, or rate limits;
- run against a browser the user did not explicitly start with CDP;
- treat a reference image as an HTTP URL — references must be local files accessible to Chrome.

That constraint is the point: the agent becomes a careful operator of a browser session the user already controls, not a replacement identity for it.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| MCP tool is missing in Claude Code | Fully restart Claude Code; MCP tools are cached at stdio-server startup. |
| Tool is missing in Hermes / Telegram | Start a new Hermes session or restart the gateway so MCP discovery runs again. |
| Chrome cannot connect | Run `npm run login`, log into ChatGPT in the opened profile, and keep that window open. |
| Reference upload fails | Use an absolute local path readable by the OS account running Chrome. |
| Server changed but tools look stale | Stop stale `node ~/.hermes/chatgpt-web-prompt-mcp/server.mjs` processes, then restart Claude Code. |
| Claude Code uses `--allowed-tools` | Explicitly allow the MCP tool names. |

Detailed Claude Code visibility notes: [`skills/automation/chatgpt-web-prompt-mcp/references/claude-code-visibility.md`](./skills/automation/chatgpt-web-prompt-mcp/references/claude-code-visibility.md).

## License

[MIT](./LICENSE)
