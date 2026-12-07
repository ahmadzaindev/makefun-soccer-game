// Headless checks for Nusantara Strike: the game boots with no console
// errors and no network requests, a match runs and the clock advances,
// forced wins and losses reach the champion screen, a draw goes to a
// penalty shootout that finishes, and every screenshot scene lands in
// its intended mode.
// Run: node tools/test.mjs
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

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
const gameUrl = `http://127.0.0.1:${server.address().port}/index.html`;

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
  for (const d of readdirSync(cache)) {
    const cand = join(cache, d, 'chrome-linux', 'chrome');
    if (d.startsWith('chromium') && existsSync(cand)) return cand;
  }
  throw new Error('No Chromium found. Set CHROMIUM_PATH.');
}

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures += 1;
}

const chromium = await loadChromium();
const browser = await chromium.launch({ executablePath: chromiumPath() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
const external = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1')) external.push(r.url()); });

await page.goto(gameUrl, { waitUntil: 'load' });
await page.waitForFunction(() => window.__NUSANTARA__ && window.__NUSANTARA__.ready);
let s = await page.evaluate(() => window.__NUSANTARA__.summary());
check('boots to menu', s.mode === 'menu', s.mode);

// Start a match and let it run: clock advances, play stays alive.
s = await page.evaluate(() => window.__NUSANTARA__.startMatch({ difficulty: 1, matchLength: 180 }));
check('kickoff starts', s.mode === 'kickoff', s.mode);
s = await page.evaluate(() => window.__NUSANTARA__.stepSeconds(25));
check('clock advances in play', s.clock >= 20, `clock=${s.clock}`);
check('match is alive', ['play', 'goal', 'out', 'kickoff'].includes(s.mode), s.mode);

// Human controls: dribble right, pass, then charge a shot.
await page.keyboard.down('d');
await page.evaluate(() => window.__NUSANTARA__.stepSeconds(1.2));
await page.keyboard.up('d');
await page.mouse.move(1050, 330);
await page.mouse.down();
await page.waitForTimeout(450);
await page.mouse.up();
s = await page.evaluate(() => window.__NUSANTARA__.stepSeconds(2));
check('human shot or pass registered', s.stats.blue.shots + s.stats.blue.passes >= 1,
  `shots=${s.stats.blue.shots} passes=${s.stats.blue.passes}`);

// Forced blue win.
await page.evaluate(() => { window.__NUSANTARA__.forceGoal('blue'); window.__NUSANTARA__.forceGoal('blue'); });
s = await page.evaluate(() => window.__NUSANTARA__.endMatch());
check('blue win reaches champion', s.mode === 'champion' && s.winner === 'blue', JSON.stringify(s.score));

// Forced red win.
await page.evaluate(() => window.__NUSANTARA__.startMatch({}));
await page.evaluate(() => window.__NUSANTARA__.forceGoal('red'));
s = await page.evaluate(() => window.__NUSANTARA__.endMatch());
check('red win reaches champion', s.mode === 'champion' && s.winner === 'red', JSON.stringify(s.score));

// Draw goes to penalties and the shootout finishes.
await page.evaluate(() => window.__NUSANTARA__.startMatch({ matchLength: 120 }));
s = await page.evaluate(() => window.__NUSANTARA__.endMatch());
check('draw shows full time', s.mode === 'fulltime', s.mode);
s = await page.evaluate(() => window.__NUSANTARA__.stepSeconds(3));
check('shootout begins', s.mode === 'penalty', s.mode);
for (let i = 0; i < 40 && s.mode === 'penalty'; i++) {
  if (s.penalty && s.penalty.turn === 'blue') {
    await page.mouse.move(1138, 292);
    await page.mouse.down();
    await page.waitForTimeout(380);
    await page.mouse.up();
  } else {
    await page.mouse.move(1138, 300);
    await page.mouse.down();
    await page.mouse.up();
  }
  s = await page.evaluate(() => window.__NUSANTARA__.stepSeconds(2.4));
}
check('shootout produces a winner', s.mode === 'champion' && (s.winner === 'blue' || s.winner === 'red'),
  `winner=${s.winner} pens=${JSON.stringify(s.penalty)}`);

// Screenshot scenes land in their modes (queries come from shots.json).
import { readFileSync } from 'node:fs';
const shotQueries = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
const scenes = [['match', 'play'], ['goal', 'goal'], ['penalty', 'penalty'], ['fulltime', 'champion']];
for (const [name, mode] of scenes) {
  const shot = shotQueries.find((s) => s.query.includes(`shot=${name}`));
  await page.goto(`${gameUrl}${shot.query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__NUSANTARA__ && window.__NUSANTARA__.ready);
  const sc = await page.evaluate(() => window.__NUSANTARA__.summary());
  check(`shot=${name} stages ${mode}`, sc.mode === mode, `got ${sc.mode} score=${JSON.stringify(sc.score)}`);
}

check('no console errors', errors.length === 0, errors.join(' | ').slice(0, 300));
check('no external requests', external.length === 0, external.join(' | ').slice(0, 200));

await browser.close();
server.close();
console.log(failures === 0 ? 'ALL TESTS PASS' : `${failures} TEST(S) FAILED`);
process.exitCode = failures === 0 ? 0 : 1;
