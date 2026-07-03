#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { sendPromptToChatGPT, collectLatestImages, PRESET_NAMES } from './send_prompt.mjs';

const server = new McpServer({
  name: 'chatgpt-web-prompt-mcp',
  version: '0.4.0',
});

server.registerTool(
  'submit_image_prompt',
  {
    title: 'Submit image prompt to ChatGPT Web',
    description: 'Forward a text-to-image prompt and optional local reference image files into the already-open real Chrome ChatGPT tab via CDP. Does not download generated images; it only uploads references and submits/inserts the prompt.',
    inputSchema: {
      prompt: z.string().min(1).describe('Image generation prompt to send to ChatGPT Web.'),
      aspect_ratio: z.enum(['landscape', 'square', 'portrait']).default('landscape').describe('Backward-compatible basic aspect ratio. Used when preset is omitted.'),
      preset: z.enum(PRESET_NAMES).optional().describe('Optional richer composition preset. Overrides aspect_ratio instruction when provided. Available: ' + PRESET_NAMES.join(', ') + '.'),
      reference_image_paths: z.array(z.string()).default([]).describe('Optional local image file paths to upload as references before sending the prompt. These must be readable by the macOS user running Chrome.'),
      submit: z.boolean().default(true).describe('If true press Enter; if false only upload references and insert prompt into composer for manual review.'),
      prefix: z.string().default('Generate an image from this prompt.').describe('Instruction prefix prepended before the user prompt.'),
      cdp_endpoint: z.string().default(process.env.CHATGPT_WEB_CDP_ENDPOINT || 'http://127.0.0.1:9222').describe('Chrome DevTools endpoint for the already-open real Chrome.'),
    },
  },
  async (args) => {
    try {
      const result = await sendPromptToChatGPT(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (error) {
      return {
        isError: true,
        content: [{ type: 'text', text: error?.stack || error?.message || String(error) }],
      };
    }
  }
);

server.registerTool(
  'get_latest_generated_images',
  {
    title: 'Get latest generated images from ChatGPT Web',
    description: 'Collect latest large images visible in the already-open ChatGPT Web tab. Returns MCP image content so Claude can see them, and optionally saves files locally.',
    inputSchema: {
      max_images: z.number().int().min(1).max(8).default(4).describe('Maximum number of latest images to collect.'),
      save: z.boolean().default(true).describe('Save collected images to disk.'),
      save_dir: z.string().default(process.env.CHATGPT_WEB_SAVE_DIR || `${process.env.HOME || '.'}/Downloads/chatgpt-images`).describe('Directory where images are saved when save=true.'),
      include_image_content: z.boolean().default(true).describe('Return images as MCP image content so Claude can view them.'),
      min_width: z.number().int().min(1).default(256).describe('Minimum image width to consider.'),
      min_height: z.number().int().min(1).default(256).describe('Minimum image height to consider.'),
      cdp_endpoint: z.string().default(process.env.CHATGPT_WEB_CDP_ENDPOINT || 'http://127.0.0.1:9222').describe('Chrome DevTools endpoint for the already-open real Chrome.'),
    },
  },
  async (args) => {
    try {
      const result = await collectLatestImages(args);
      const imageSummaries = result.images.map(({ data, ...rest }) => rest);
      const content = [{
        type: 'text',
        text: JSON.stringify({ ...result, images: imageSummaries }, null, 2),
      }];
      if (args.include_image_content !== false) {
        for (const img of result.images) {
          if (img.data) {
            content.push({ type: 'image', data: img.data, mimeType: img.mime_type || 'image/png' });
          }
        }
      }
      return { content };
    } catch (error) {
      return {
        isError: true,
        content: [{ type: 'text', text: error?.stack || error?.message || String(error) }],
      };
    }
  }
);

server.registerTool(
  'download_latest_generated_images',
  {
    title: 'Download latest generated images from ChatGPT Web',
    description: 'Save latest large images visible in the already-open ChatGPT Web tab to local files. Does not return image bytes.',
    inputSchema: {
      max_images: z.number().int().min(1).max(8).default(4).describe('Maximum number of latest images to save.'),
      save_dir: z.string().default(process.env.CHATGPT_WEB_SAVE_DIR || `${process.env.HOME || '.'}/Downloads/chatgpt-images`).describe('Directory where images are saved.'),
      min_width: z.number().int().min(1).default(256).describe('Minimum image width to consider.'),
      min_height: z.number().int().min(1).default(256).describe('Minimum image height to consider.'),
      cdp_endpoint: z.string().default(process.env.CHATGPT_WEB_CDP_ENDPOINT || 'http://127.0.0.1:9222').describe('Chrome DevTools endpoint for the already-open real Chrome.'),
    },
  },
  async (args) => {
    try {
      const result = await collectLatestImages({ ...args, save: true, include_image_content: false });
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (error) {
      return {
        isError: true,
        content: [{ type: 'text', text: error?.stack || error?.message || String(error) }],
      };
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
