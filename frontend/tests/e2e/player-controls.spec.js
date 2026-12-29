import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { postProgress } from './progress-helpers.js';

// The library fixtures are empty .mp4 files. Serve a real 40-second clip in
// their place so playback, seeking and `ended` run for real.
const clip = readFileSync(new URL('../fixtures/tiny-video.webm', import.meta.url));

const video = page => page.locator('video');
const time = page => video(page).evaluate(v => v.currentTime);
const isPaused = page => video(page).evaluate(v => v.paused);
const current = page => page.locator('[aria-current="true"][data-testid^="lesson-video-"]');

test.beforeEach(async ({ page }) => {
  const users = await (await page.request.get('/api/users')).json();
  const admin = users.find(user => user.name === (process.env.PW_ADMIN_NAME || 'root'));
  const login = await page.request.post('/api/users/auth', {
    data: { userId: admin.id, password: process.env.PW_ADMIN_PASSWORD || 'TestAdminPass!' }
  });
  expect(login.ok()).toBe(true);
  const catalog = await (await page.request.get('/api/courses')).json();
  const course = catalog.items.find(item => item.videoCount >= 2);
  await postProgress(page.request, '/api/user-progress/' + admin.id, {
    data: { courseId: course.id, data: { completed: {}, favorite: false, progress: {} } }
  });
  await page.route(/\/api\/content\/.*\.mp4$/, route => {
    const [, from, to] = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range || '') || [null, '0', ''];
    const start = Number(from);
    const end = to ? Number(to) : clip.length - 1;
    return route.fulfill({
      status: 206,
      headers: {
        'content-type': 'video/mp4',
        'accept-ranges': 'bytes',
        'content-range': `bytes ${start}-${end}/${clip.length}`
      },
      body: clip.subarray(start, end + 1)
    });
  });
  await page.goto(`/courses/${course.id}`);
  await expect.poll(() => video(page).evaluate(v => v.duration)).toBeGreaterThan(39);
});

test('buttons and page-wide shortcuts drive playback', async ({ page }) => {
  await page.getByTestId('player-skip-forward').click();
  await expect.poll(() => time(page)).toBeCloseTo(10, 0);
  await expect(page.getByTestId('player-time')).toContainText('0:10 / 0:40');

  // Focus is outside the player: on a lesson row, then on the speed menu.
  await current(page).focus();
  await page.keyboard.press('l');
  await expect.poll(() => time(page)).toBeCloseTo(20, 0);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => time(page)).toBeCloseTo(10, 0);
  await page.keyboard.press('j');
  await page.keyboard.press('j');
  expect(await time(page)).toBe(0);

  await page.keyboard.press('k');
  await expect.poll(() => isPaused(page)).toBe(false);
  await page.getByTestId('player-play').click();
  await expect.poll(() => isPaused(page)).toBe(true);

  await page.keyboard.press('Shift+>');
  await expect(page.getByTestId('player-speed')).toHaveValue('1.25');
  await page.keyboard.press('Shift+<');
  await expect(page.getByTestId('player-speed')).toHaveValue('1');
  await page.keyboard.press('m');
  await expect(page.getByTestId('player-mute')).toHaveAttribute('aria-label', 'Unmute');
});

test('typing in the lesson search does not control the player', async ({ page }) => {
  const search = page.getByTestId('lesson-search-input');
  await search.click();
  await page.keyboard.type('kl m');
  await expect(search).toHaveValue('kl m');
  expect(await time(page)).toBe(0);
  expect(await isPaused(page)).toBe(true);
});

test('fullscreen keeps speed controls, and idle playback hides them', async ({ page }) => {
  await page.getByTestId('player-fullscreen').click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.dataset.testid)).toBe('player-stage');
  await page.getByTestId('player-speed').selectOption('1.5');
  expect(await video(page).evaluate(v => v.playbackRate)).toBe(1.5);
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
  await page.getByTestId('player-speed').selectOption('1');

  const controls = page.getByTestId('player-controls');
  await video(page).click({ position: { x: 80, y: 60 } });
  await expect.poll(() => isPaused(page)).toBe(false);
  await expect(controls).toHaveCSS('opacity', '0');
  await page.mouse.move(400, 250);
  await expect(controls).toHaveCSS('opacity', '1');
});

test('a finished lesson offers the next one, and cancelling stays put', async ({ page }) => {
  const first = await current(page).getAttribute('data-testid');
  const finish = async () => {
    await video(page).evaluate(v => { v.currentTime = v.duration - 0.5; });
    await page.keyboard.press('k');
    await expect(page.getByTestId('player-next-prompt')).toBeVisible();
  };

  await finish();
  await page.getByTestId('player-next-cancel').click();
  await expect(page.getByTestId('player-next-prompt')).toHaveCount(0);
  await page.waitForTimeout(5500);
  await expect(current(page)).toHaveAttribute('data-testid', first);

  // With autoplay off there is no countdown.
  await page.getByTestId('player-autoplay-next').uncheck();
  await finish();
  await expect(page.getByTestId('player-next-prompt')).not.toContainText('Starting in');

  // Turning it back on starts the countdown, which advances and plays.
  await page.getByTestId('player-autoplay-next').check();
  await expect(page.getByTestId('player-next-prompt')).toContainText('Starting in');
  await expect(current(page)).not.toHaveAttribute('data-testid', first, { timeout: 8000 });
  await expect.poll(() => isPaused(page)).toBe(false);
});

test('controls fit a 320px screen with subtitles available', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await video(page).evaluate(v => v.addTextTrack('subtitles', 'Portuguese (Brazil)', 'pt-BR'));
  await expect(page.getByTestId('player-subtitle-selector')).toBeVisible();
  const fits = await page.getByTestId('player-controls').evaluate(bar => {
    const edge = bar.getBoundingClientRect().right;
    return [...bar.querySelectorAll('button, select')].every(el => el.getBoundingClientRect().right <= edge);
  });
  expect(fits).toBe(true);
});
