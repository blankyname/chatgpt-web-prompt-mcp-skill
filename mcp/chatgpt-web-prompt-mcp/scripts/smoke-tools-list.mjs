#!/usr/bin/env node
import { spawn } from 'node:child_process';

const child = spawn('node', ['server.mjs'], { stdio: ['pipe', 'pipe', 'pipe'] });
let buf = '';
child.stdout.on('data', d => { buf += d.toString(); });
child.stderr.on('data', d => { process.stderr.write(d); });
function send(obj) { child.stdin.write(JSON.stringify(obj) + '\n'); }
function waitFor(pred, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      for (const line of buf.trim().split(/\n/).filter(Boolean)) {
        try { const obj = JSON.parse(line); if (pred(obj)) { clearInterval(timer); resolve(obj); return; } } catch {}
      }
      if (Date.now() - start > timeout) { clearInterval(timer); reject(new Error('timeout: ' + buf)); }
    }, 50);
  });
}
send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'smoke', version: '0' } } });
await waitFor(o => o.id === 1);
send({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
const tools = await waitFor(o => o.id === 2);
console.log(JSON.stringify({ tools: tools.result.tools.map(t => t.name) }, null, 2));
child.kill('SIGTERM');
