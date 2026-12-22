/**
 * Screenshots for the public tutorial at /guide, taken from the seeded demo lab.
 *
 *   npm run db:seed && npm run build && npm start   # in one shell
 *   node e2e/guide-shots.mjs                        # in another
 *
 * Writes public/guide/*.jpg. It records a few real actions first (a note, a
 * result, a role change) so the activity log and the lab overview show what
 * they look like in use. Give the demo lab a paid plan first (a
 * workspace_subscriptions row), or every picture carries the free-plan bar. Run it against the demo database only.
 */
import { chromium } from 'playwright';

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3001';
const CHROME = process.env.E2E_CHROMIUM;
const OUT = new URL('../public/guide/', import.meta.url).pathname;
const PASSWORD = 'demo-password-1';

const browser = await chromium.launch(CHROME ? { executablePath: CHROME } : {});

async function login(email, viewport = { width: 1280, height: 800 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: viewport.width < 500 });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: /log in|sign in/i }).click();
  await page.waitForURL(/dashboard|start/);
  return page;
}

async function shot(page, name, path, { scrollTo, element, prepare } = {}) {
  if (path) await page.goto(`${BASE}${path}`);
  await page.waitForLoadState('networkidle');
  if (prepare) await prepare(page);
  // A focused box brings up the dictation button, which covers the form.
  await page.evaluate(() => document.activeElement?.blur());
  // The floating assistant button covers content in a still image.
  await page.addStyleTag({ content: '[data-labbot-launcher]{display:none!important}' }).catch(() => {});
  if (scrollTo) await page.getByText(scrollTo, { exact: true }).first().scrollIntoViewIfNeeded();
  const target = element ? element(page) : page;
  await target.screenshot({ path: `${OUT}${name}.jpg`, type: 'jpeg', quality: 62 });
  console.log(`  ✓ ${name}`);
}

const prof = await login('demo@labhinge.test');
const student = await login('j.okafor@labhinge.test');

// A little real use, so the log and the overview have something to show.
// A run with a real record and a few gaps: the best illustration of both.
await prof.goto(`${BASE}/experiments`);
const experiment = await prof
  .getByRole('link', { name: /Recovery troubleshooting/ })
  .first()
  .getAttribute('href');
await student.goto(`${BASE}${experiment}`);
await student.getByLabel('Add a note').fill('Re-ran the blank: background is back under 0.05.');
await student.getByRole('button', { name: 'Add note' }).click();
await student.waitForFunction(() => document.querySelector('#note-body')?.value === '');

// Something in every list: an empty page explains nothing.
const today = new Date();
const day = (n) => new Date(today.getTime() + n * 86_400_000).toISOString().slice(0, 10);
await prof.goto(`${BASE}/tasks`);
for (const [title, who, due] of [
  ['Re-run EXP-003 with the 10 mL rinse', 'Joseph Okafor', 1],
  ['Order polypropylene vials', 'Rin Tanaka', 2],
  ['Upload the raw LC-MS files for EXP-002', 'Joseph Okafor', 3],
  ['Draft the methods section', 'Dr Elena Marsh', 4],
]) {
  await prof.fill('#task-title', title);
  const value = await prof.locator('#task-assignee option', { hasText: who }).first().getAttribute('value');
  await prof.selectOption('#task-assignee', value);
  await prof.fill('#task-due', day(due));
  await prof.getByRole('button', { name: 'Add task' }).click();
  await prof.getByText(title).locator('visible=true').first().waitFor();
  await prof.waitForLoadState('networkidle');
}
await prof.goto(`${BASE}/calendar`);
const monday = -((today.getDay() + 6) % 7);
for (const [title, offset, time, end] of [
  ['Group meeting', 0, '10:00', '11:30'],
  ['LC-MS booked: PFAS batch 4', 2, '13:00', '15:00'],
  ['Column repack', 3, '09:00', '10:00'],
]) {
  await prof.fill('#ev-title', title);
  await prof.fill('#ev-date', day(monday + offset));
  await prof.fill('#ev-time', time);
  await prof.getByLabel('Ends').first().fill(end);
  await prof.getByRole('button', { name: 'Add', exact: true }).click();
  await prof.getByText(title).first().waitFor();
}
const say = async (page, text) => {
  await page.goto(`${BASE}/chat`);
  await page.fill('#chat-box', text);
  await page.getByRole('button', { name: 'Send' }).click();
  await page.getByText(text.slice(0, 30)).first().waitFor();
};
await say(student, 'The 10 mL rinse on EXP-003 brought recovery back up. Blank is clean too.');
await say(prof, 'Good. Was that with the polypropylene vials?');
await say(student, 'Yes, same as EXP-005. I will write it into the notes.');
await say(prof, 'Then make it v4 of the protocol so nobody uses the old rinse.');
await prof.goto(`${BASE}/files`);
for (const [name, text] of [
  ['breakthrough-EXP-005.csv', 'bed_volumes,c_over_c0\n10,0.01\n40,0.12\n58,0.50\n80,0.94\n'],
  ['column-dimensions.csv', 'column,length_cm,id_mm\nA,15,10\nB,15,10\n'],
]) {
  await prof.locator('input[type=file]').first().setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
  await prof.getByText(name).first().waitFor();
}

await shot(prof, 'home', '/dashboard');
await shot(prof, 'record', '/experiments/new', {
  // Show the quickest way in: describing the run in your own words.
  prepare: async (page) => {
    // The box is only there when the server has an AI key.
    const box = page.getByLabel('What you did');
    if (await box.count()) await box.fill('Ran the tensiometer on soil extract batch 3 at 25 °C, ring flamed between readings. Noisy after sample 6, probably a bubble. Raw files on the lab PC under D:\\Tensiometer\\2026-10.');
    await page.evaluate(() => window.scrollTo(0, 0));
  },
});
await shot(prof, 'experiment', experiment);
await shot(prof, 'completeness', null, {
  element: (page) =>
    page.locator('div.rounded-xl', { has: page.getByRole('heading', { name: 'Record completeness' }) }).last(),
});
await shot(prof, 'run-again', `/experiments/new?from=${experiment.split('/').pop()}`);
await shot(prof, 'record-check', '/experiments/record-check');
await shot(prof, 'activity', '/activity');
await shot(prof, 'people', '/team');
await shot(student, 'start-here', '/start');
await shot(prof, 'tasks', '/tasks');
await shot(prof, 'chat', '/chat');
await shot(prof, 'calendar', '/calendar');
await shot(prof, 'files', '/files');

await prof.goto(`${BASE}/projects`);
const project = await prof.getByRole('link', { name: /PFAS Removal Study/ }).first().getAttribute('href');
await prof.goto(`${BASE}${project}`);
const runs = await prof.evaluate(() =>
  [...document.querySelectorAll('main a')]
    .map((a) => a.getAttribute('href'))
    .filter((h) => h && /^\/experiments\/[0-9a-f-]{36}$/.test(h))
    .map((h) => h.split('/').pop()),
);
await prof.goto(`${BASE}${project}/compare?ids=${[...new Set(runs)].slice(0, 3).join(',')}`);
await shot(prof, 'compare', null, {
  element: (page) => page.locator('div.rounded-xl', { has: page.getByRole('heading', { name: 'Differences' }) }).first(),
});

const phone = await login('j.okafor@labhinge.test', { width: 390, height: 844 });
await shot(phone, 'phone', experiment);

// The front page and the sign-in page: content only, no sidebar, in one shape.
async function crop(name, path, ready, { x = 256, width = 832, height = 520, prepare } = {}) {
  await prof.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
  await prof.getByText(ready).locator('visible=true').first().waitFor();
  if (prepare) await prepare(prof);
  await prof.evaluate(() => document.activeElement?.blur());
  await prof.addStyleTag({ content: '[data-labbot-launcher]{display:none!important}' });
  await prof.screenshot({ path: `${OUT}${name}.jpg`, type: 'jpeg', quality: 62, clip: { x, y: 0, width, height } });
  console.log(`  ✓ ${name}`);
}
await crop('landing-home', '/dashboard', 'Your lab this week', { x: 0, width: 1280, height: 640 });
await crop('landing-record', '/experiments/new', 'Record an experiment', {
  x: 344,
  prepare: async (page) => {
    await page.fill('#title', 'Resin column at 30 °C');
    await page.fill('#objective', 'Does breakthrough come earlier at summer temperature?');
    await page.locator('#title').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 150));
  },
});
await crop('landing-compare', `${project}/compare?ids=${[...new Set(runs)].slice(0, 2).join(',')}`, 'Differences', {
  x: 240,
  width: 1040,
  height: 650,
  prepare: (page) =>
    page
      .getByRole('heading', { name: 'Differences' })
      .evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 44)),
});
await crop('landing-check', '/experiments/record-check', 'Record check');

await browser.close();
