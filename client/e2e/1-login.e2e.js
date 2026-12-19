// Critical flow 1 – Login and role-based screens (M1, SCRUM-31)
import { test, expect } from '@playwright/test';
import { CHILD, PARENT, TEACHER, login } from './helpers';

test('rejects a wrong password', async ({ page }) => {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(PARENT);
  await page.locator('input[type="password"]').fill('wrong-password');
  await page.getByRole('button', { name: /giriş/i }).click();

  await expect(page.getByText(/invalid email or password/i)).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('sends each role to its own dashboard', async ({ page }) => {
  await login(page, PARENT, '/parent-dashboard');
  await expect(page.getByRole('heading', { name: 'Veli Paneli' })).toBeVisible();

  await login(page, TEACHER, '/specialist-dashboard');

  await login(page, CHILD, '/child-dashboard');
  await expect(page.getByRole('heading', { name: 'My Tasks' })).toBeVisible();
});

test('keeps a child out of the parent screens', async ({ page }) => {
  await login(page, CHILD, '/child-dashboard');
  await page.goto('/parent-dashboard');
  // FR-M1-05: another role's screen sends the child back to their own home screen
  await expect(page).toHaveURL(/\/child-dashboard/);
  await expect(page.getByRole('heading', { name: 'My Tasks' })).toBeVisible();
});

test('logs the parent out', async ({ page }) => {
  await login(page, PARENT, '/parent-dashboard');
  await page.getByRole('button', { name: 'Çıkış yap' }).click();
  await page.goto('/parent-dashboard');
  await expect(page).toHaveURL(/\/login/);
});
