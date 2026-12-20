// Critical flow – Specialist entries and role-based access (M5, SCRUM-78)
import { test, expect } from '@playwright/test';
import { CHILD, PARENT, TEACHER, linkThroughApi, login } from './helpers';

test('specialist adds an entry, parent sees it read-only, child cannot access it', async ({ page, request }) => {
  await linkThroughApi(request, TEACHER);

  const entryText = `Read a short story aloud ${Date.now()}`;
  const entriesUrl = '/children/1/entries';

  // 1. The linked teacher adds a specialist entry (FR-M5-01).
  await login(page, TEACHER, '/specialist-dashboard');
  await page.goto(entriesUrl);

  await expect(page.getByRole('heading', { name: 'Uzman Notları' })).toBeVisible();

  await page.getByLabel('Tarih', { exact: true }).fill('2026-12-20');
  await page.getByLabel('Gelişim alanı (isteğe bağlı)').selectOption('language');
  await page.getByLabel('Not', { exact: true }).fill(entryText);
  await page.getByRole('button', { name: 'Notu ekle', exact: true }).click();

  await expect(page.getByRole('status')).toHaveText('Not eklendi.');

  // 2. The new entry appears in the list (FR-M5-02).
  const entry = page.getByTestId('entry').filter({ hasText: entryText });

  await expect(entry).toBeVisible();
  await expect(entry).toContainText('Alan: Dil');
  await expect(entry.getByRole('button', { name: 'Düzenle', exact: true })).toBeVisible();

  // 3. The parent sees the entry but cannot add or edit entries.
  await login(page, PARENT, '/parent-dashboard');
  await page.goto(entriesUrl);

  await expect(page.getByRole('heading', { name: 'Uzman Notları' })).toBeVisible();
  await expect(entry).toBeVisible();
  await expect(entry).toContainText('Alan: Dil');

  await expect(page.getByRole('heading', { name: 'Yeni not ekle' })).toHaveCount(0);
  await expect(page.getByLabel('Not', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Notu ekle', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Düzenle', exact: true })).toHaveCount(0);

  // 4. The child cannot access the entries page (FR-M5-05).
  await login(page, CHILD, '/child-dashboard');
  await page.goto(entriesUrl);

  await expect(page).toHaveURL(/\/child-dashboard$/);
  await expect(page.getByRole('heading', { name: 'Uzman Notları' })).toHaveCount(0);
  await expect(page.getByText(entryText, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Notu ekle', exact: true })).toHaveCount(0);
});
