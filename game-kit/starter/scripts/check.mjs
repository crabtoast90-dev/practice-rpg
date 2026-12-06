// npm run check: build, open the site headless on laptop and phone, walk through every
// screen on the test clock, save screenshots, and fail on console errors, failed
// requests, a frozen state, figures out of frame, or a browser sim that differs from
// the same sim run in Node. Add steps here for every feature you build.
//   npm run check                    build and check this checkout
//   npm run check -- --url=<live>    check a deployed site instead
//   npm run check -- --only=defeat   only the runs whose name contains "defeat" (quick iteration;
//                                    the full check must still pass before a merge)
import { build, preview } from 'vite';
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXAMPLE } from '../src/example/data.js';
import { runFight, fightDigest } from '../src/example/sim.js';
import { applyTune } from '../src/tune.js';
import { CAPS, loadNotes, saveNotes, notesToText } from '../src/feedback-store.js';

const RUNS = 'check-output';
const KEEP = 5;
const OUT = join(RUNS, new Date().toISOString().replace(/[:.]/g, '-')); // one folder per run
const URL_ARG = process.argv.find((a) => a.startsWith('--url='))?.slice(6);
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const SEED = 1;
const LOSE_TUNE = 'foe.atk:90'; // a foe strong enough to win, to check the Defeat path

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (existsSync('/opt/pw-browsers/chromium')) return '/opt/pw-browsers/chromium';
  return undefined; // playwright's own download, if installed
}

const failures = [];
const log = [];
const summaries = [];
mkdirSync(OUT, { recursive: true });
for (const old of readdirSync(RUNS).filter((f) => /^\d{4}-/.test(f)).sort().slice(0, -KEEP)) rmSync(join(RUNS, old), { recursive: true, force: true });

// Node determinism: the same seed must give the same fight, event for event.
for (const seed of [SEED, 2, 3]) {
  const [x, y] = [runFight(EXAMPLE, seed), runFight(EXAMPLE, seed)];
  if (JSON.stringify(x.events) !== JSON.stringify(y.events)) failures.push(`[node] seed ${seed}: two runs differ`);
  else summaries.push(`[node] seed ${seed} fight twice: identical (${x.result}, ${x.actions} actions)`);
}

// Feedback storage (Node): screenshots capped oldest first, a full or broken storage never throws.
{
  const fake = (limit = Infinity) => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { if (v.length > limit) throw new Error('quota'); this.data[k] = v; } });
  const note = (i, shotLen) => ({ id: `n${i}`, at: 'x', reason: 'Idea', text: `note ${i}`, errors: [], shot: 'S'.repeat(shotLen) });
  const st = fake();
  let list = [];
  for (let i = 0; i < 60; i++) list = saveNotes(st, 'k', [...list, note(i, 100_000)]).notes; // 6M characters of screenshots offered
  const shots = list.reduce((a, n) => a + (n.shot?.length ?? 0), 0);
  const firstWithShot = list.findIndex((n) => n.shot);
  if (shots > CAPS.shotChars) failures.push(`[node] feedback: screenshots total ${shots} characters, cap is ${CAPS.shotChars}`);
  else if (!list.at(-1).shot || list[0].shot || firstWithShot < 1) failures.push('[node] feedback: the oldest screenshots were not the ones dropped');
  else if (list.length !== 60 || loadNotes(st, 'k').length !== 60) failures.push('[node] feedback: notes were lost when screenshots were dropped');
  else summaries.push(`[node] feedback storage: 60 notes offered with 6 MB of screenshots, kept ${shots} characters of screenshots (newest), all 60 notes`);
  const tiny = saveNotes(fake(250_000), 'k', Array.from({ length: 8 }, (_, i) => note(i, 90_000))); // storage that only takes 250 KB
  if (!tiny.ok || JSON.stringify(tiny.notes).length > 250_000 || tiny.notes.at(-1).id !== 'n7') failures.push('[node] feedback: a small storage quota was not handled');
  else summaries.push(`[node] feedback storage: a 250 KB quota is handled (${tiny.notes.length} notes kept, newest first)`);
  const dead = saveNotes(fake(10), 'k', [note(0, 50)]);
  if (dead.ok) failures.push('[node] feedback: unusable storage reported success');
  if (loadNotes({ getItem: () => 'not json' }, 'k').length) failures.push('[node] feedback: corrupt storage was not ignored');
  if (!notesToText([note(1, 0)], { game: 'g', commit: 'c' }).includes('id: n1')) failures.push('[node] feedback: text export is missing the id');
}

// The look: DESIGN.md and src/theme.css must list the same values; no other stylesheet may hold colors.
{
  const theme = readFileSync('src/theme.css', 'utf8');
  const design = readFileSync('DESIGN.md', 'utf8');
  const vars = [...theme.split('@media')[0].matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]);
  const rows = design.split('\n').filter((l) => l.startsWith('|') && l.includes('`--')).map((l) => l.split('|').map((c) => c.trim()));
  const documented = new Map();
  for (const cells of rows) {
    const names = [...cells[2].matchAll(/`(--[a-z0-9-]+)`/g)].map((m) => m[1]);
    const values = cells[3].split(' / ');
    names.forEach((n, i) => documented.set(n, names.length === values.length ? values[i] : cells[3]));
  }
  let drift = 0;
  for (const [n, v] of vars) {
    if (!documented.has(n)) { failures.push(`[design] ${n} is in src/theme.css but not in DESIGN.md`); drift++; }
    else if (documented.get(n).toLowerCase() !== v.toLowerCase()) { failures.push(`[design] ${n}: DESIGN.md says "${documented.get(n)}", src/theme.css says "${v}"`); drift++; }
  }
  for (const n of documented.keys()) if (!vars.some(([k]) => k === n)) { failures.push(`[design] ${n} is in DESIGN.md but not in src/theme.css`); drift++; }
  for (const f of readdirSync('src').filter((f) => f.endsWith('.css') && f !== 'theme.css')) {
    const hard = readFileSync(join('src', f), 'utf8').match(/#[0-9a-fA-F]{3,8}\b|\b(rgb|rgba|hsl|hsla)\(/g);
    if (hard) { failures.push(`[design] src/${f} has colors of its own (${[...new Set(hard)].join(', ')}): use var(--color-...) from src/theme.css`); drift++; }
  }
  if (!drift) summaries.push(`[design] DESIGN.md matches src/theme.css (${vars.length} values); no colors outside theme.css`);
}

let server;
let base = URL_ARG;
if (!base) {
  await build({ logLevel: 'warn' });
  server = await preview({ preview: { port: 4327, strictPort: false }, logLevel: 'warn' });
  base = server.resolvedUrls.local[0];
}
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const shot = (page, name, step) => page.screenshot({ path: join(OUT, `${name}-${step}.png`) });
const state = (page) => page.evaluate(() => window.__game.state());
const advance = (page, ms) => page.evaluate((t) => window.__game.advance(t), ms);

async function run(name, contextOptions, script, extra = '') {
  if (ONLY && !name.includes(ONLY)) return;
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  page.on('console', (msg) => {
    const line = `[${name}] console.${msg.type()}: ${msg.text()}`;
    log.push(line);
    if (msg.type() === 'error') failures.push(line);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) failures.push(`[${name}] HTTP ${res.status()} ${res.url()}`);
  });
  page.on('pageerror', (err) => failures.push(`[${name}] page error: ${err.message}`));
  page.on('request', (req) => {
    const u = req.url();
    if (!/^(data|blob):/.test(u) && new URL(u).origin !== new URL(base).origin) failures.push(`[${name}] request left the site: ${u}`);
  });
  const url = new URL(base);
  url.search = `?test&seed=${SEED}${extra}`;
  await page.goto(url.href.replace('test=', 'test'));
  await page.waitForFunction(() => window.__game?.state().loaded, null, { timeout: 60000 });
  await script(page, name);
  await context.close();
}

// Every figure's feet and head must be on screen (x within 80% so the body and weapon fit too).
function checkFraming(name, s) {
  for (const f of s.framing) {
    const [fx, fy] = f.feet;
    const [hx, hy] = f.head;
    if (Math.abs(fx) > 0.8 || Math.abs(hx) > 0.8 || fy < -0.97 || hy > 0.9) failures.push(`[${name}] ${f.id} out of frame (feet ${f.feet}, head ${f.head})`);
  }
}

// The test clock must move the figures' idle loops (a frozen state fails).
async function checkAlive(page, name) {
  const a = (await state(page)).figures.map((f) => f.clipTime);
  await advance(page, 300);
  const b = (await state(page)).figures.map((f) => f.clipTime);
  if (!a.length || a.every((t, i) => t === b[i])) failures.push(`[${name}] figures frozen: animation clock did not move`);
}

// Play the seeded fight to the end on screen and compare it with the same fight in Node.
async function playFight(page, name, click, data, want) {
  const node = runFight(data, SEED);
  let s = await state(page);
  let still = 0;
  let last = -1;
  let shotMid = false;
  for (let i = 0; i < 2000 && !s.example.result; i++) {
    await advance(page, 250);
    s = await state(page);
    if (s.example.applied === last && ++still > 20) { failures.push(`[${name}] playback stuck at event ${last}`); break; }
    if (s.example.applied !== last) still = 0;
    last = s.example.applied;
    if (!shotMid && s.example.applied >= 4) { shotMid = true; await shot(page, name, '2-mid-fight'); }
  }
  if (!s.example.result) return failures.push(`[${name}] fight did not finish on screen`);
  await advance(page, 600);
  await shot(page, name, '3-result');
  if (!(await page.isVisible('#example-end'))) failures.push(`[${name}] result banner not shown`);
  const nodeDigest = fightDigest(node.events);
  if (s.example.result !== node.result || s.example.digest !== nodeDigest) failures.push(`[${name}] fight differs from Node (browser ${s.example.result} ${s.example.digest}, Node ${node.result} ${nodeDigest})`);
  else summaries.push(`[${name}] fight played to the end on screen: ${s.example.result}, matches Node (${nodeDigest})`);
  if (want && s.example.result !== want) failures.push(`[${name}] expected ${want}, got ${s.example.result}`);
  summaries.push(`## ${name} result\n${await page.evaluate(() => window.__game.stateText())}`);
  await click('#again');
  await advance(page, 100);
  s = await state(page);
  if (s.example.applied !== 0 || s.example.result) failures.push(`[${name}] Play again did not restart the fight`);
}

async function walk(page, name, click) {
  await advance(page, 100);
  let s = await state(page);
  if (s.screen !== 'start') failures.push(`[${name}] expected the start screen, got ${s.screen}`);
  if (!(await page.isEnabled('.mode[data-mode="example"]'))) failures.push(`[${name}] mode button not enabled after loading`);
  await shot(page, name, '0-start');
  await page.keyboard.press('n');
  await advance(page, 50);
  if ((await page.locator('#fb-button, #fb-window').count()) || (await state(page)).paused) failures.push(`[${name}] feedback is not off in ?test (button or N key reacted)`);
  await click('.mode[data-mode="example"]');
  await advance(page, 200);
  s = await state(page);
  if (s.screen !== 'example' || s.figures.length !== 2) failures.push(`[${name}] example: screen ${s.screen}, ${s.figures.length} figures (expected 2)`);
  checkFraming(name, s);
  await checkAlive(page, name);
  await shot(page, name, '1-example');
  summaries.push(`## ${name} example\n${await page.evaluate(() => window.__game.stateText())}`);
  await playFight(page, name, click, EXAMPLE);
  await click('#back');
  await advance(page, 100);
  if ((await state(page)).screen !== 'start') failures.push(`[${name}] back did not return to the start screen`);
}

// ?mode skips the start screen; ?tune changes numbers by name (Node applies the same string).
async function tunedLoss(page, name, click) {
  await advance(page, 100);
  if ((await state(page)).screen !== 'example') failures.push(`[${name}] ?mode=example did not skip the start screen`);
  await playFight(page, name, click, applyTune(EXAMPLE, LOSE_TUNE), 'lose');
}

// ?debug shows the FPS overlay.
async function debugOverlay(page, name) {
  await advance(page, 100);
  if (!(await page.isVisible('#fps'))) failures.push(`[${name}] ?debug did not show the FPS overlay`);
  summaries.push(`[${name}] ?debug overlay visible`);
}


// Feedback notes: open with the button (phone) or N (laptop), the game pauses, save a note in two taps,
// the game resumes exactly, the note is stored, copied, downloaded and cleared. ?feedbacktest turns it on in ?test.
async function feedbackFlow(page, name, click, key) {
  await advance(page, 1000);
  await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'check sample error', filename: 'check.js', lineno: 1 })));
  const snap = async () => { const s = await state(page); return JSON.stringify({ t: s.time, ex: s.example, f: s.figures }); };
  const before = await snap();
  if (key) await page.keyboard.press('n'); else await click('#fb-button');
  if (!(await page.isVisible('#fb-window'))) return failures.push(`[${name}] feedback window did not open`);
  if (!(await state(page)).paused) failures.push(`[${name}] game not paused while the feedback window is open`);
  await advance(page, 700);
  if ((await snap()) !== before) failures.push(`[${name}] game moved while the feedback window was open`);
  if (!(await page.$eval('#fb-shot', (i) => i.src.startsWith('data:image/jpeg') && i.naturalWidth > 0))) failures.push(`[${name}] no screenshot in the feedback window`);
  await shot(page, name, '4-feedback-window');
  await click('.fb-chip[data-reason="Too hard"]');
  await page.fill('#fb-text', 'Check note <b>bold</b> & more');
  await click('#fb-save'); // two taps: a reason, then Save
  if (await page.isVisible('#fb-window')) failures.push(`[${name}] window still open after Save`);
  if ((await snap()) !== before || (await state(page)).paused) failures.push(`[${name}] game state not restored exactly after closing`);
  await advance(page, 500);
  if (Math.abs((await state(page)).time - JSON.parse(before).t - 0.5) > 0.02) failures.push(`[${name}] game did not resume after closing`);
  await shot(page, name, '5-feedback-saved');
  const notes = await page.evaluate(() => window.__game.feedback.notes());
  const raw = await page.evaluate(() => window.__game.feedback.notes().length && localStorage.getItem(window.__game.feedback.key));
  const n = notes[0];
  if (notes.length !== 1 || !raw || JSON.parse(raw).length !== 1) failures.push(`[${name}] note not stored on the device (${notes.length} notes)`);
  else if (n.reason !== 'Too hard' || n.text !== 'Check note <b>bold</b> & more' || n.seed !== String(SEED) || n.mode !== 'example' || !n.commit || !n.gameTime || !/screen example/.test(n.summary) || !n.shot?.startsWith('data:image/jpeg') || !/^[a-z0-9]{6}$/.test(n.id) || !n.errors.some((e) => e.includes('check sample error'))) failures.push(`[${name}] stored note is missing context: ${JSON.stringify({ ...n, shot: n.shot?.slice(0, 22) })}`);
  else summaries.push(`[${name}] feedback: window paused the game, note ${n.id} stored (reason, text, seed ${n.seed}, mode ${n.mode}, build ${n.commit}, ${n.shot.length} char screenshot, sample error captured); game resumed exactly`);

  if (key) await page.keyboard.press('n'); else await click('#fb-button');
  await click('#fb-copy');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  for (const want of [`id: ${n.id}`, 'reason: Too hard', 'Check note <b>bold</b> & more', 'seed: 1', 'mode: example', `build: ${n.commit}`, 'check sample error']) if (!copied.includes(want)) failures.push(`[${name}] copied text is missing "${want}"`);
  const [dl] = await Promise.all([page.waitForEvent('download'), click('#fb-download')]);
  const file = readFileSync(await dl.path(), 'utf8');
  if (!/feedback-\d{4}-\d\d-\d\d\.html$/.test(dl.suggestedFilename()) || !file.includes('data:image/jpeg') || !file.includes(n.id) || file.includes('<b>bold</b>')) failures.push(`[${name}] downloaded file is wrong (${dl.suggestedFilename()})`);
  await shot(page, name, '6-feedback-export');
  await click('#fb-clear');
  if (!(await page.isVisible('#fb-clear-yes'))) failures.push(`[${name}] Clear notes did not ask to confirm`);
  await click('#fb-clear-no');
  if ((await page.evaluate(() => window.__game.feedback.notes().length)) !== 1) failures.push(`[${name}] "Keep them" lost the note`);
  await click('#fb-clear');
  await click('#fb-clear-yes');
  if ((await page.evaluate(() => window.__game.feedback.notes().length)) !== 0) failures.push(`[${name}] Clear notes did not clear`);
  await page.keyboard.press('Escape');
  if (await page.isVisible('#fb-window') || (await snap()) === '') failures.push(`[${name}] Esc did not close the window`);
  summaries.push(`[${name}] feedback: copy (clipboard text has id, reason, note, seed, mode, build, errors), download (html with screenshot, note text escaped), clear with confirm: all worked; no request left the site`);
}

const DEVICES = {
  laptop: [{ viewport: { width: 1280, height: 720 } }, (page) => (sel) => page.click(sel)],
  phone: [{ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, (page) => (sel) => page.tap(sel)],
};
for (const [name, [opts, input]] of Object.entries(DEVICES)) {
  await run(name, opts, (page) => walk(page, name, input(page)));
  await run(`${name}-defeat`, opts, (page) => tunedLoss(page, `${name}-defeat`, input(page)), `&mode=example&tune=${LOSE_TUNE}`);
}
await run('laptop-feedback', { ...DEVICES.laptop[0], permissions: ['clipboard-read', 'clipboard-write'] }, (page) => feedbackFlow(page, 'laptop-feedback', DEVICES.laptop[1](page), true), '&mode=example&feedbacktest');
await run('phone-feedback', { ...DEVICES.phone[0], permissions: ['clipboard-read', 'clipboard-write'] }, (page) => feedbackFlow(page, 'phone-feedback', DEVICES.phone[1](page), false), '&mode=example&feedbacktest');
await run('laptop-debug', DEVICES.laptop[0], (page) => debugOverlay(page, 'laptop-debug'), '&debug');

await browser.close();
await server?.close();

const report = [
  `# Check ${failures.length ? 'FAILED' : 'passed'}${ONLY ? ` (ONLY runs matching "${ONLY}")` : ''} — ${new Date().toISOString()}`,
  `target: ${base}`,
  '',
  ...summaries,
  '',
  '## failures',
  ...(failures.length ? failures : ['none']),
  '',
  '## console',
  ...(log.length ? log : ['(empty)']),
].join('\n');
writeFileSync(join(OUT, 'summary.txt'), report + '\n');
console.log(report);
console.log(`\nScreenshots and summary in ${OUT}/`);
process.exit(failures.length ? 1 : 0);
