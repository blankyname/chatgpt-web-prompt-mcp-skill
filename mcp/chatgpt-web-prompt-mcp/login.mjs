#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const endpoint = process.env.CHATGPT_WEB_CDP_ENDPOINT || 'http://127.0.0.1:9222';
const port = new URL(endpoint).port || '9222';
const profileDir = process.env.CHATGPT_WEB_CHROME_PROFILE || path.join(os.homedir(), 'chrome-chatgpt-debug');
const chromePath = process.env.CHATGPT_WEB_CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

if (!fs.existsSync(chromePath)) {
  console.error(`Chrome not found at ${chromePath}. Set CHATGPT_WEB_CHROME_PATH.`);
  process.exit(1);
}
fs.mkdirSync(profileDir, { recursive: true });
const args = [
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profileDir}`,
  '--no-first-run',
  '--no-default-browser-check',
  'https://chatgpt.com/'
];
console.log(`Opening Chrome CDP on ${endpoint}`);
console.log(`Profile: ${profileDir}`);
console.log('Log into ChatGPT in the opened window and keep it open while using the MCP tools.');
const child = spawn(chromePath, args, { detached: true, stdio: 'ignore' });
child.unref();
