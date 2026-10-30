// OWNER: S6. Four phones play a 5-round Party Mix through the real UI (docs/MASTER_PLAN.md §9 S6 P0.2).
// Run: E2E=1 pnpm e2e  (or E2E=1 E2E_BASE_URL=https://... pnpm e2e against a deployed build).
// Sessions are cached in .sessions/e2e-<n>.json and injected as Supabase auth cookies, because anonymous
// sign-up is rate limited (~30/hour/IP). The phase is read from GET /state as the source of truth and
// every phone must show the matching `phase-<phase>` screen.
import { config } from 'dotenv';
import { devices, expect, test, type BrowserContext, type Page } from '@playwright/test';
import type { Family, Phase, RoomState } from '../../src/lib/contracts/types';
import { loadSession, sessionCookies, sessionFromCookies, supabaseEnv, writeCachedSession } from '../../scripts/sim/session';

config({ path: '.env.local', quiet: true });

const BASE = process.env.E2E_BASE_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;
const PLAYERS = ['Host', 'Aarav', 'Diya', 'Kabir'] as const;
const ROUNDS = 5;
const UI_TIMEOUT = 15_000;

// iPhone 13 viewport/touch on Chromium by default (no WebKit download needed); E2E_BROWSER=webkit for Safari.
test.use({ browserName: process.env.E2E_BROWSER === 'webkit' ? 'webkit' : 'chromium' });

test.skip(process.env.E2E !== '1', 'E2E disabled: set E2E=1 (needs the full app and the shared Supabase project)');

interface Phone {
  name: string;
  sessionName: string;
  context: BrowserContext;
  page: Page;
}

async function openPhone(browser: import('@playwright/test').Browser, i: number): Promise<Phone> {
  const env = supabaseEnv();
  const sessionName = `e2e-${i}`;
  const { session } = await loadSession(sessionName, { env, log: console.warn });
  const { defaultBrowserType: _ignored, ...iphone } = devices['iPhone 13'];
  const context = await browser.newContext({ ...iphone, baseURL: BASE });
  await context.addCookies(sessionCookies(env.url, session).map((c) => ({ ...c, url: BASE, sameSite: 'Lax' as const })));
  const page = await context.newPage();
  page.setDefaultTimeout(UI_TIMEOUT); // a missing element fails fast instead of hanging the 10 min test
  return { name: PLAYERS[i], sessionName, context, page };
}

/** Save the browser's (possibly rotated) session back to the cache so the next run can reuse it. */
async function persistSession(phone: Phone): Promise<void> {
  const env = supabaseEnv();
  const s = sessionFromCookies(env.url, await phone.context.cookies(BASE));
  if (s) writeCachedSession(phone.sessionName, s);
}

async function accessToken(phone: Phone): Promise<string> {
  const s = sessionFromCookies(supabaseEnv().url, await phone.context.cookies(BASE));
  if (!s) throw new Error(`${phone.name} has no Supabase session cookie`);
  return s.access_token;
}

async function fetchState(code: string, token: string): Promise<RoomState> {
  const res = await fetch(`${BASE}/api/rooms/${code}/state`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  expect(res.status, `GET /state returned ${res.status}`).toBeLessThan(500);
  return (await res.json()) as RoomState;
}

async function fillProfile(page: Page, nickname: string): Promise<void> {
  await page.getByTestId('nickname-input').fill(nickname);
  await page.getByTestId('adult-checkbox').check();
  await page.getByTestId('profile-submit').click();
}

/** Do whatever this phone's screen asks for in the current phase (no-op if it has nothing to do). */
async function act(phone: Phone, family: Family, phase: Phase, n: number): Promise<void> {
  const { page } = phone;
  if (phase === 'answer' && family === 'predict') {
    if (!(await page.getByTestId('yes-btn').isVisible())) return; // already submitted
    await page.getByTestId(n % 2 ? 'no-btn' : 'yes-btn').click();
    await page.getByTestId('guess-slider').fill(String(25 + n * 15));
    await page.getByTestId('submit-answer').click();
    return;
  }
  if (phase === 'answer') {
    const input = page.getByTestId('answer-input');
    if (!(await input.isVisible())) return; // Hot Seat subject, or already submitted
    await input.fill(family === 'herd' ? (n === 3 ? 'Chai' : 'Pizza') : `${phone.name} ships to prod on Friday`);
    await page.getByTestId('submit-answer').click();
    return;
  }
  if (phase === 'vote') {
    const testId = family === 'pick_player' ? 'vote-player' : 'ballot-item';
    const option = page.locator(`[data-testid="${testId}"]:not([disabled])`).first();
    await option.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
    if (await option.isVisible()) await option.click();
  }
}

test('4 phones play a 5-round Party Mix', async ({ browser }) => {
  const phones: Phone[] = [];
  for (let i = 0; i < PLAYERS.length; i++) phones.push(await openPhone(browser, i)); // sequential: rate limit
  const [host, ...guests] = phones;

  try {
    // Host creates the room from the landing page.
    await host.page.goto('/');
    await host.page.getByTestId('preset-party_mix').click();
    await fillProfile(host.page, host.name);
    await host.page.waitForURL(/\/play\/[A-Z0-9]{5}/, { timeout: UI_TIMEOUT });
    const code = host.page.url().match(/\/play\/([A-Z0-9]{5})/)![1];
    await expect(host.page.getByTestId('lobby')).toBeVisible({ timeout: UI_TIMEOUT });
    await expect(host.page.getByTestId('room-code')).toHaveText(code);

    // Three friends join through the share link.
    for (const g of guests) {
      await g.page.goto(`/j/${code}`);
      await fillProfile(g.page, g.name);
      await g.page.waitForURL(new RegExp(`/play/${code}`), { timeout: UI_TIMEOUT });
      await expect(g.page.getByTestId('lobby')).toBeVisible({ timeout: UI_TIMEOUT });
    }
    await expect(host.page.getByTestId('lobby-player')).toHaveCount(PLAYERS.length, { timeout: UI_TIMEOUT });

    // Host sets 5 rounds in the lobby settings, then starts.
    await host.page.getByTestId('open-settings').click();
    await host.page.getByTestId(`rounds-${ROUNDS}`).click();
    await host.page.keyboard.press('Escape');
    const token = await accessToken(host);
    await expect.poll(async () => (await fetchState(code, token)).room.settings.rounds, { timeout: UI_TIMEOUT }).toBe(ROUNDS);
    await host.page.getByTestId('start-game').click();

    // Play: the API says which phase we are in; every phone must show it and act on it.
    const seen = new Map<number, Set<Phase>>();
    const handled = new Set<string>();
    const deadline = Date.now() + 8 * 60_000;
    let final: RoomState | null = null;
    while (Date.now() < deadline) {
      const s = await fetchState(code, token);
      if (s.room.status === 'ended') {
        final = s;
        break;
      }
      const r = s.round;
      const key = r ? `${r.id}:${r.phase}` : '';
      if (r && s.room.status === 'playing' && !handled.has(key) && r.phase !== 'intro' && r.phase !== 'done') {
        handled.add(key);
        const phase = r.phase;
        await Promise.all(
          phones.map(async (p, n) => {
            const screen = p.page.getByTestId(`phase-${phase}`);
            const shown = await screen.waitFor({ state: 'visible', timeout: UI_TIMEOUT }).then(() => true, () => false);
            if (!shown) {
              const now = await fetchState(code, token);
              // Only a failure if the room is still in this phase (a fast auto-advance can skip past it).
              expect(now.round && `${now.round.id}:${now.round.phase}` !== key, `${p.name} never showed phase-${phase} in round ${r.idx + 1}`).toBeTruthy();
              return;
            }
            if (!seen.has(r.idx)) seen.set(r.idx, new Set());
            seen.get(r.idx)!.add(phase);
            await act(p, r.family, phase, n).catch(async (e: unknown) => {
              // A timer can end the phase mid-action; that is only a failure if the phase is still open.
              const now = await fetchState(code, token);
              if (now.round && `${now.round.id}:${now.round.phase}` === key) throw e;
            });
          }),
        );
        if (phase === 'reveal') {
          // Host skips the rest of the reveal to keep the test short.
          const next = host.page.getByTestId('next-round');
          if (await next.isVisible()) await next.click();
        }
      }
      await host.page.waitForTimeout(500);
    }

    expect(final, 'game did not end within 8 minutes').not.toBeNull();
    expect(final!.room.totalRounds).toBe(ROUNDS);
    expect([...seen.keys()].sort()).toEqual([0, 1, 2, 3, 4]);
    for (const [idx, phases] of seen) expect(phases.has('reveal'), `round ${idx + 1} reveal not shown`).toBeTruthy();
    const allPhases = new Set([...seen.values()].flatMap((p) => [...p]));
    expect(allPhases.has('answer') && allPhases.has('vote')).toBeTruthy();
    expect(final!.final?.awards.length ?? 0).toBeGreaterThan(0);

    for (const p of phones) {
      await expect(p.page.getByTestId('ended')).toBeVisible({ timeout: UI_TIMEOUT });
      await expect(p.page.getByTestId('award-card').first()).toBeVisible({ timeout: UI_TIMEOUT });
    }
  } finally {
    for (const p of phones) {
      await persistSession(p).catch(() => {});
      await p.context.close();
    }
  }
});
