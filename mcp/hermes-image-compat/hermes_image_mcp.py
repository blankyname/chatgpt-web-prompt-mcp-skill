#!/usr/bin/env python3
"""MCP bridge for Claude Code image workflows.

Server name: hermes-image

This bridge keeps the original Hermes image_generate wrapper, and also exposes
our newer ChatGPT Web CDP prompt-forwarding workflow so existing Claude Code
configs that already point at `hermes-image` do not need a new MCP server name.

Runtime assumptions:
- HERMES_HOME defaults to ~/.hermes for Hermes image_generate config.
- ChatGPT Web workflow uses the real Chrome/CDP bridge at http://127.0.0.1:9222.
- Reference images must be local files readable by the OS user running Chrome.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Literal

# Make this script robust when launched by Claude Code from any cwd.
os.environ.setdefault("HERMES_HOME", os.path.expanduser("~/.hermes"))
REPO = Path(os.environ.get("HERMES_AGENT_REPO", os.path.expanduser("~/.hermes/hermes-agent")))
CHATGPT_MCP_DIR = Path(os.environ.get("CHATGPT_WEB_PROMPT_MCP_DIR", os.path.expanduser("~/.hermes/chatgpt-web-prompt-mcp")))
if str(REPO) not in sys.path:
    sys.path.insert(0, str(REPO))

from mcp.server.fastmcp import FastMCP  # noqa: E402

mcp = FastMCP("hermes-image")


def _json_dumps(obj: object) -> str:
    return json.dumps(obj, ensure_ascii=False, indent=2)


def _run_chatgpt_web_function(function_name: str, payload: dict, timeout: int = 180) -> str:
    """Run a function exported by chatgpt-web-prompt-mcp/send_prompt.mjs."""
    if not CHATGPT_MCP_DIR.exists():
        return _json_dumps({
            "success": False,
            "error": f"Missing ChatGPT Web MCP directory: {CHATGPT_MCP_DIR}",
        })

    node_code = f"""
import {{ {function_name} }} from './send_prompt.mjs';
const payload = JSON.parse(process.argv[1]);
try {{
  const result = await {function_name}(payload);
  console.log(JSON.stringify(result, null, 2));
}} catch (error) {{
  console.error(error?.stack || error?.message || String(error));
  process.exit(1);
}}
"""
    try:
        proc = subprocess.run(
            ["node", "--input-type=module", "-e", node_code, json.dumps(payload)],
            cwd=str(CHATGPT_MCP_DIR),
            text=True,
            capture_output=True,
            timeout=timeout,
            check=False,
            env={
                **os.environ,
                "CHATGPT_WEB_CDP_ENDPOINT": payload.get("cdp_endpoint") or os.environ.get("CHATGPT_WEB_CDP_ENDPOINT", "http://127.0.0.1:9222"),
            },
        )
    except Exception as exc:
        return _json_dumps({"success": False, "error": str(exc)})

    if proc.returncode != 0:
        return _json_dumps({
            "success": False,
            "error": proc.stderr.strip() or proc.stdout.strip() or f"node exited {proc.returncode}",
        })
    return proc.stdout.strip()


@mcp.tool()
def generate_image(
    prompt: str,
    aspect_ratio: Literal["landscape", "square", "portrait"] = "landscape",
) -> str:
    """Generate an image using Hermes' configured image backend.

    This is the original Hermes bridge path: Claude -> hermes-image -> Hermes
    image_generate -> active `image_gen.provider` in ~/.hermes/config.yaml.
    It is text-to-image only; for reference images use submit_image_prompt.
    """
    from tools.image_generation_tool import _handle_image_generate

    raw = _handle_image_generate({"prompt": prompt, "aspect_ratio": aspect_ratio})
    try:
        parsed = json.loads(raw) if isinstance(raw, str) else raw
        return _json_dumps(parsed)
    except Exception:
        return str(raw)


@mcp.tool()
def image_backend_status() -> str:
    """Return the Hermes image generation backend/model currently configured."""
    from tools.image_generation_tool import _active_image_capabilities

    try:
        caps = _active_image_capabilities()
    except Exception as exc:
        return _json_dumps({"success": False, "error": str(exc)})
    return _json_dumps({"success": True, **caps})


@mcp.tool()
def submit_image_prompt(
    prompt: str,
    preset: str = "square",
    aspect_ratio: Literal["landscape", "square", "portrait"] = "landscape",
    reference_image_paths: list[str] | None = None,
    submit: bool = True,
    prefix: str = "Generate an image from this prompt.",
    cdp_endpoint: str = "http://127.0.0.1:9222",
) -> str:
    """Submit a prompt and optional reference images to real Chrome ChatGPT Web.

    This does not download the generated image. It uploads local reference files,
    inserts the prompt into ChatGPT Web, and presses Enter when submit=true.
    Use get_latest_generated_images afterward so Claude can inspect/save results.
    """
    payload = {
        "prompt": prompt,
        "preset": preset or None,
        "aspect_ratio": aspect_ratio,
        "reference_image_paths": reference_image_paths or [],
        "submit": submit,
        "prefix": prefix,
        "cdp_endpoint": cdp_endpoint,
    }
    return _run_chatgpt_web_function("sendPromptToChatGPT", payload)


@mcp.tool()
def get_latest_generated_images(
    max_images: int = 4,
    save: bool = True,
    save_dir: str = os.path.expanduser("~/Downloads/chatgpt-images"),
    include_image_content: bool = False,
    min_width: int = 256,
    min_height: int = 256,
    cdp_endpoint: str = "http://127.0.0.1:9222",
) -> str:
    """Collect latest large images visible in ChatGPT Web and save them locally.

    Returns JSON with dimensions, mime type, byte size and saved paths. The
    separate `chatgpt-web-prompt` MCP server can return true MCP image content;
    this compatibility bridge returns JSON only.
    """
    payload = {
        "max_images": max_images,
        "save": save,
        "save_dir": save_dir,
        "include_image_content": include_image_content,
        "min_width": min_width,
        "min_height": min_height,
        "cdp_endpoint": cdp_endpoint,
    }
    return _run_chatgpt_web_function("collectLatestImages", payload)


@mcp.tool()
def download_latest_generated_images(
    max_images: int = 4,
    save_dir: str = os.path.expanduser("~/Downloads/chatgpt-images"),
    min_width: int = 256,
    min_height: int = 256,
    cdp_endpoint: str = "http://127.0.0.1:9222",
) -> str:
    """Save latest large images visible in ChatGPT Web to local files."""
    payload = {
        "max_images": max_images,
        "save": True,
        "save_dir": save_dir,
        "include_image_content": False,
        "min_width": min_width,
        "min_height": min_height,
        "cdp_endpoint": cdp_endpoint,
    }
    return _run_chatgpt_web_function("collectLatestImages", payload)


if __name__ == "__main__":
    mcp.run()
