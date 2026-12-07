// Captures the four entry screenshots from the real game in headless
// Chromium. Each ?shot= scene runs the actual simulation forward from a
// fixed seed (see game/src/shots.js), so the frames are genuine renders
// of game/index.html, never mockups.
// Run: node tools/screenshots.mjs
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));

// ES modules do not load from file:// in Chromium, so serve game/ over a
// throwaway localhost server, exactly as a static host would.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = join(root, 'game', path === '/' ? 'index.html' : path);
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const gameBase = `http://127.0.0.1:${server.address().port}/index.html`;

async function loadChromium() {
  try {
    const pw = await import('playwright-core');
    return pw.chromium;
  } catch { /* fall through to the shared install */ }
  const shared = join(homedir(), 'workspace', 'makefun', 'space', 'node_modules', 'playwright-core', 'index.mjs');
  const pw = await import(pathToFileURL(shared).href);
  return pw.chromium;
}

function chromiumPath() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(cache)) {
    for (const d of readdirSync(cache)) {
      const cand = join(cache, d, 'chrome-linux', 'chrome');
      if (d.startsWith('chromium') && existsSync(cand)) return cand;
    }
  }
  throw new Error('No Chromium found. Set CHROMIUM_PATH.');
}

const chromium = await loadChromium();
const browser = await chromium.launch({ executablePath: chromiumPath() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
for (const shot of shots) {
  const url = gameBase + shot.query;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__NUSANTARA__ && window.__NUSANTARA__.ready);
  await page.waitForTimeout(900);
  const summary = await page.evaluate(() => window.__NUSANTARA__.summary());
  const out = join(root, 'screenshots', shot.name);
  await page.screenshot({ path: out, type: 'jpeg', quality: 86 });
  console.log('captured', shot.name, JSON.stringify(summary));
}
await browser.close();
server.close();
console.log('done');
