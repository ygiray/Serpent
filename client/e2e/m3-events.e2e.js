// M3 – Weekly schedule E2E (SCRUM-94)
// The parent adds an event on the weekly schedule page; the child logs in and sees it, without the form.
import { test, expect } from '@playwright/test';
import { CHILD, PARENT, login } from './helpers';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const pad = (n) => String(n).padStart(2, '0');

test('parent adds an event and the child sees it in the weekly schedule', async ({ page }) => {
  // Today is always in the week the page opens on.
  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const dayName = DAY_NAMES[(now.getDay() + 6) % 7];
  const title = `Swimming lesson ${Date.now()}`;

  // 1. The parent adds an event for today
  await login(page, PARENT, '/parent-dashboard');
  await page.goto('/events');
  await expect(page.getByRole('heading', { name: 'Weekly Schedule' })).toBeVisible();
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Date', { exact: true }).fill(today);
  await page.getByLabel('Start time', { exact: true }).fill('10:00');
  await page.getByLabel('End time', { exact: true }).fill('11:00');
  await page.getByRole('button', { name: 'Add event' }).click();

  // The event is listed under today's day
  await expect(page.getByRole('region', { name: dayName }).getByText(title)).toBeVisible();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('');

  // 2. The child sees the same event, but cannot add events
  await login(page, CHILD, '/child-dashboard');
  await page.goto('/events');
  await expect(page.getByRole('region', { name: dayName }).getByText(title)).toBeVisible();
  await expect(page.getByText('10:00–11:00').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add event' })).toHaveCount(0);
});

test('the form rejects an event whose end is before its start', async ({ page }) => {
  await login(page, PARENT, '/parent-dashboard');
  await page.goto('/events');
  await page.getByLabel('Title', { exact: true }).fill('Wrong times');
  await page.getByLabel('Date', { exact: true }).fill('2026-12-15');
  await page.getByLabel('Start time', { exact: true }).fill('11:00');
  await page.getByLabel('End time', { exact: true }).fill('10:00');
  await page.getByRole('button', { name: 'Add event' }).click();

  await expect(page.getByRole('alert')).toHaveText('End time must be after start time.');
  await expect(page.getByText('Wrong times')).toHaveCount(0);
});
