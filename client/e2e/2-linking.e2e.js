// Critical flow 2 – Linking a specialist and losing access after unlinking (M2, SCRUM-54)
import { test, expect } from '@playwright/test';
import { PARENT, TEACHER, login } from './helpers';

test('parent links a specialist, the specialist sees the child, and loses access after unlinking', async ({ page }) => {
  // 1. Parent links the teacher by email
  await login(page, PARENT, '/parent-dashboard');
  await page.getByRole('link', { name: 'Bağlı uzmanlar' }).click();
  await expect(page.getByRole('heading', { name: 'Bağlı uzmanlar' })).toBeVisible();

  await page.getByLabel('Uzmanın e-postası').fill(TEACHER);
  await page.getByLabel('Uzman türü').selectOption('teacher');
  await page.getByRole('button', { name: 'Bağla', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Mehmet Teacher bağlandı.');
  await expect(page.getByRole('listitem').filter({ hasText: 'Mehmet Teacher' })).toBeVisible();

  // An unregistered email gets an error (FR-M2-02)
  await page.getByLabel('Uzmanın e-postası').fill('nobody@serpent.test');
  await page.getByRole('button', { name: 'Bağla', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Bu e-posta ile kayıtlı bir uzman yok.');

  // 2. The teacher now sees the child
  await login(page, TEACHER, '/specialist-dashboard');
  await page.goto('/tasks/assign');
  await expect(page.getByLabel('Select Child')).toContainText('Can Demo');

  // 3. Parent unlinks the teacher, with confirmation
  await login(page, PARENT, '/parent-dashboard');
  await page.goto('/children/1/links');
  await page.getByRole('button', { name: 'Bağlantıyı kaldır' }).click();
  await page.getByRole('button', { name: 'Evet, çıkar' }).click();
  await expect(page.getByText('Henüz bağlı uzman yok.')).toBeVisible();

  // 4. The teacher no longer sees the child (FR-M2-05)
  await login(page, TEACHER, '/specialist-dashboard');
  await page.goto('/tasks/assign');
  await expect(page.getByText('No accessible children found.')).toBeVisible();
});
