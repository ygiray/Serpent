// M8 – AI weekly summary E2E (SCRUM-97). The backend runs with AI_MODE=mock.
// A summary is created on the summary page, shown with the "AI-generated" label and its source
// records, and the reader can give feedback. A child cannot open the page.
import { test, expect } from '@playwright/test';
import { CHILD, PARENT, PASSWORD, TEACHER, linkThroughApi, login } from './helpers';

const pad = (n) => String(n).padStart(2, '0');

// Adds an event for today to child 1 through the API, so the summary has a source record.
async function addEventThroughApi(request, title) {
  const res = await request.post('/api/auth/login', { data: { email: PARENT, password: PASSWORD } });
  const { token } = await res.json();
  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const created = await request.post('/api/children/1/events', {
    headers: { Authorization: `Bearer ${token}` },
    data: { title, startsAt: `${today}T09:00`, endsAt: `${today}T10:00` },
  });
  expect(created.status()).toBe(201);
  return (await created.json()).id;
}

test('parent creates a summary labelled AI-generated, sees its sources and gives feedback', async ({ page, request }) => {
  const eventId = await addEventThroughApi(request, `Music class ${Date.now()}`);

  await login(page, PARENT, '/parent-dashboard');
  await page.goto('/children/1/summary');
  await page.getByRole('button', { name: 'Bu haftanın özetini oluştur' }).click();

  const summary = page.getByRole('article').first();
  await expect(summary.getByText('AI-generated')).toBeVisible();
  await expect(summary.getByText(/Mock summary/)).toBeVisible();
  await expect(summary.getByRole('link', { name: `Etkinlik #${eventId}` })).toBeVisible();

  await summary.getByRole('button', { name: 'Faydalı' }).click();
  await expect(summary.getByText('Geri bildiriminiz: Faydalı')).toBeVisible();
});

test('a linked specialist also gets an AI-generated summary', async ({ page, request }) => {
  await linkThroughApi(request, TEACHER);

  await login(page, TEACHER, '/specialist-dashboard');
  await page.goto('/children/1/summary');
  await page.getByRole('button', { name: 'Bu haftanın özetini oluştur' }).click();

  await expect(page.getByRole('article').first().getByText('AI-generated')).toBeVisible();
});

test('a child cannot open the summary page', async ({ page }) => {
  await login(page, CHILD, '/child-dashboard');
  await page.goto('/children/1/summary');

  await expect(page).toHaveURL(/\/child-dashboard/); // sent back to the child's own home (FR-M1-05)
  await expect(page.getByRole('button', { name: 'Bu haftanın özetini oluştur' })).toHaveCount(0);
});
