#!/usr/bin/env node
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

export const IMAGE_PRESETS = {
  landscape: 'Use a horizontal landscape composition, roughly 16:9.',
  square: 'Use a square 1:1 composition.',
  portrait: 'Use a vertical portrait composition, roughly 9:16.',
  widescreen: 'Use a cinematic widescreen horizontal composition, 16:9.',
  ultrawide: 'Use an ultra-wide panoramic cinematic composition, roughly 21:9.',
  story: 'Use a vertical social story composition, 9:16, optimized for phone screens.',
  poster: 'Use a vertical poster composition, roughly 2:3, with strong title-safe framing.',
  book_cover: 'Use a book-cover composition, roughly 6:9, with centered subject and cover-safe margins.',
  banner: 'Use a wide website/banner composition, roughly 3:1, with important subject centered and safe margins.',
  profile: 'Use a square profile/avatar composition, 1:1, centered subject, readable at small size.',
  thumbnail: 'Use a horizontal YouTube-style thumbnail composition, 16:9, bold readable focal point.',
  product: 'Use a clean product-shot composition, usually square 1:1, centered product with commercial lighting.',
};

export const PRESET_NAMES = Object.keys(IMAGE_PRESETS);

function presetInstruction({ preset, aspect }) {
  const key = typeof preset === 'string' && preset.trim() ? preset.trim() : aspect;
  if (IMAGE_PRESETS[key]) return IMAGE_PRESETS[key];
  if (IMAGE_PRESETS[aspect]) return IMAGE_PRESETS[aspect];
  return IMAGE_PRESETS.landscape;
}

function normalizeReferenceImagePaths(value) {
  if (value == null) return [];
  if (typeof value === 'string') value = [value];
  if (!Array.isArray(value)) throw new Error('reference_image_paths must be an array of local file paths');
  const out = [];
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const resolved = path.resolve(item.trim());
    if (!fs.existsSync(resolved)) throw new Error(`Reference image does not exist: ${resolved}`);
    const st = fs.statSync(resolved);
    if (!st.isFile()) throw new Error(`Reference image path is not a file: ${resolved}`);
    out.push(resolved);
  }
  if (out.length > 10) throw new Error('Too many reference images; max is 10');
  return out;
}

async function findComposer(page, timeout = 45000) {
  const selectors = [
    '#prompt-textarea',
    'textarea[data-testid="prompt-textarea"]',
    'textarea[placeholder*="Message"]',
    'div[contenteditable="true"]#prompt-textarea',
    'div[contenteditable="true"][data-testid="prompt-textarea"]',
    'div.ProseMirror[contenteditable="true"]',
    'div[contenteditable="true"]'
  ];
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    for (const selector of selectors) {
      const loc = page.locator(selector).last();
      try {
        if (await loc.count()) {
          const visible = await loc.isVisible().catch(() => false);
          const editable = await loc.isEditable().catch(() => true);
          if (visible && editable) return loc;
        }
      } catch {}
    }
    await page.waitForTimeout(500);
  }
  return null;
}

async function uploadReferenceImages(page, imagePaths, timeoutMs = 60000) {
  if (!imagePaths.length) return { uploaded: 0, paths: [] };

  // ChatGPT normally keeps one or more hidden <input type=file> controls in the
  // composer. Playwright can set hidden file inputs directly, which is more
  // stable than clicking the plus/attachment button whose labels change often.
  const input = page.locator('input[type="file"]').last();
  const count = await input.count().catch(() => 0);
  if (!count) {
    throw new Error('Could not find ChatGPT file upload input. Open ChatGPT, make sure attachments are available for this account/model, and retry.');
  }
  await input.setInputFiles(imagePaths, { timeout: timeoutMs });

  // Give the UI a chance to create thumbnails and finish local upload prep.
  // We intentionally do not wait for generation or download anything.
  await page.waitForTimeout(Math.min(8000, Math.max(2500, imagePaths.length * 1500)));
  return { uploaded: imagePaths.length, paths: imagePaths };
}

export async function sendPromptToChatGPT({
  prompt,
  aspect_ratio = 'landscape',
  preset = undefined,
  cdp_endpoint = process.env.CHATGPT_WEB_CDP_ENDPOINT || 'http://127.0.0.1:9222',
  submit = true,
  prefix = 'Generate an image from this prompt.',
  timeout_ms = 60000,
  reference_image_paths = [],
} = {}) {
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    throw new Error('prompt is required');
  }
  const imagePaths = normalizeReferenceImagePaths(reference_image_paths);
  const browser = await chromium.connectOverCDP(cdp_endpoint, { timeout: 15000 });
  try {
    const context = browser.contexts()[0] || await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    let page = context.pages().find(p => (p.url() || '').includes('chatgpt.com')) || context.pages()[0] || await context.newPage();
    page.setDefaultTimeout(timeout_ms);
    if (!(page.url() || '').includes('chatgpt.com')) {
      await page.goto('https://chatgpt.com/', { waitUntil: 'domcontentloaded', timeout: timeout_ms });
    } else {
      await page.bringToFront().catch(() => {});
    }
    await page.waitForTimeout(1000);

    const upload = await uploadReferenceImages(page, imagePaths, timeout_ms);

    const composer = await findComposer(page, timeout_ms);
    if (!composer) {
      throw new Error('Could not find ChatGPT composer. Make sure the CDP Chrome is open, logged into ChatGPT, and not stuck on CAPTCHA/login.');
    }
    const refInstruction = imagePaths.length
      ? `Use the ${imagePaths.length} attached image${imagePaths.length === 1 ? '' : 's'} as visual reference${imagePaths.length === 1 ? '' : 's'} for style, composition, characters, and details as appropriate.`
      : '';
    const selectedPreset = preset || aspect_ratio;
    const fullPrompt = `${prefix} ${presetInstruction({ preset, aspect: aspect_ratio })} ${refInstruction} Prompt: ${prompt.trim()}`.replace(/\s+/g, ' ').trim();
    await composer.click();
    await page.keyboard.insertText(fullPrompt);
    if (submit) await page.keyboard.press('Enter');
    return {
      ok: true,
      submitted: Boolean(submit),
      url: page.url(),
      prompt: prompt.trim(),
      aspect_ratio,
      preset: selectedPreset,
      preset_instruction: presetInstruction({ preset, aspect: aspect_ratio }),
      reference_images_uploaded: upload.uploaded,
      reference_image_paths: upload.paths,
      message: submit ? 'Prompt submitted to ChatGPT Web.' : 'Prompt inserted into ChatGPT composer but not submitted.',
    };
  } finally {
    await browser.close().catch(() => {}); // disconnect from CDP; Chrome stays open
  }
}

function extensionFromMime(mimeType) {
  const clean = String(mimeType || '').split(';', 1)[0].toLowerCase();
  if (clean === 'image/jpeg' || clean === 'image/jpg') return 'jpg';
  if (clean === 'image/webp') return 'webp';
  if (clean === 'image/gif') return 'gif';
  return 'png';
}

function safeImageName(index, mimeType) {
  const ts = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  return `chatgpt_${ts}_${String(index + 1).padStart(2, '0')}.${extensionFromMime(mimeType)}`;
}

async function fetchImageFromPage(page, src) {
  return await page.evaluate(async (url) => {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Image fetch failed: HTTP ${resp.status}`);
    const blob = await resp.blob();
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return {
      data: btoa(binary),
      mimeType: blob.type || 'image/png',
      byteLength: bytes.length,
    };
  }, src);
}

export async function collectLatestImages({
  cdp_endpoint = process.env.CHATGPT_WEB_CDP_ENDPOINT || 'http://127.0.0.1:9222',
  max_images = 4,
  min_width = 256,
  min_height = 256,
  save_dir = process.env.CHATGPT_WEB_SAVE_DIR || path.join(process.env.HOME || '.', 'Downloads', 'chatgpt-images'),
  save = true,
  include_image_content = true,
  timeout_ms = 30000,
} = {}) {
  const limit = Math.max(1, Math.min(Number(max_images || 4), 8));
  const browser = await chromium.connectOverCDP(cdp_endpoint, { timeout: 15000 });
  try {
    const context = browser.contexts()[0] || await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const pages = context.pages();
    const page = pages.find(p => (p.url() || '').includes('chatgpt.com')) || pages[0] || await context.newPage();
    page.setDefaultTimeout(timeout_ms);
    if (!(page.url() || '').includes('chatgpt.com')) {
      await page.goto('https://chatgpt.com/', { waitUntil: 'domcontentloaded', timeout: timeout_ms });
    } else {
      await page.bringToFront().catch(() => {});
    }
    await page.waitForTimeout(1000);

    const candidates = await page.evaluate(({ minWidth, minHeight }) => {
      const imgs = Array.from(document.images || []);
      return imgs
        .map((img, domIndex) => ({
          src: img.currentSrc || img.src || '',
          width: img.naturalWidth || img.width || 0,
          height: img.naturalHeight || img.height || 0,
          alt: img.alt || '',
          domIndex,
        }))
        .filter(img => img.src && img.width >= minWidth && img.height >= minHeight);
    }, { minWidth: Number(min_width || 256), minHeight: Number(min_height || 256) });

    const seen = new Set();
    const selected = [];
    for (const img of candidates.reverse()) {
      if (seen.has(img.src)) continue;
      seen.add(img.src);
      selected.push(img);
      if (selected.length >= limit) break;
    }

    if (save) fs.mkdirSync(save_dir, { recursive: true });
    const images = [];
    for (let i = 0; i < selected.length; i++) {
      const img = selected[i];
      const fetched = await fetchImageFromPage(page, img.src);
      let filePath = null;
      if (save) {
        filePath = path.join(save_dir, safeImageName(i, fetched.mimeType));
        fs.writeFileSync(filePath, Buffer.from(fetched.data, 'base64'));
      }
      images.push({
        index: i,
        width: img.width,
        height: img.height,
        alt: img.alt,
        mime_type: fetched.mimeType,
        byte_length: fetched.byteLength,
        path: filePath,
        data: include_image_content ? fetched.data : undefined,
      });
    }

    return {
      ok: true,
      url: page.url(),
      image_count: images.length,
      save_dir: save ? save_dir : null,
      images,
      message: images.length
        ? `Collected ${images.length} image(s) from ChatGPT Web.`
        : 'No large images found in the current ChatGPT Web page.',
    };
  } finally {
    await browser.close().catch(() => {});
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const raw = process.argv.slice(2).join(' ');
  const prompt = raw || process.env.CHATGPT_WEB_PROMPT;
  const refs = process.env.CHATGPT_WEB_REFERENCE_IMAGE_PATHS
    ? process.env.CHATGPT_WEB_REFERENCE_IMAGE_PATHS.split(':').filter(Boolean)
    : [];
  sendPromptToChatGPT({ prompt, reference_image_paths: refs }).then(
    r => { console.log(JSON.stringify(r, null, 2)); },
    e => { console.error(e.stack || e.message || String(e)); process.exit(1); }
  );
}
