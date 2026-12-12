// Shared steps for the E2E tests.
import { expect } from '@playwright/test';

export const PASSWORD = 'password';
export const PARENT = 'parent@serpent.test';
export const TEACHER = 'teacher@serpent.test';
export const CHILD = 'child@serpent.test';

// Logs in through the login page and waits for the role's dashboard.
export async function login(page, email, dashboard) {
  await page.goto('/login');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.getByRole('button', { name: /giriş/i }).click();
  await expect(page).toHaveURL(new RegExp(dashboard));
}

// Links a specialist to child 1 through the API (setup for flows that need a link).
export async function linkThroughApi(request, specialistEmail) {
  const res = await request.post('/api/auth/login', { data: { email: PARENT, password: PASSWORD } });
  const { token } = await res.json();
  const link = await request.post('/api/children/1/links', {
    headers: { Authorization: `Bearer ${token}` },
    data: { email: specialistEmail, specialistType: 'teacher' },
  });
  expect([201, 409]).toContain(link.status()); // 409: already linked
}
