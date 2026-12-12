// Critical flow 3 – Assign a task, the child marks it done, the assigner sees the status (M4, SCRUM-72)
import { test, expect } from '@playwright/test';
import { CHILD, TEACHER, linkThroughApi, login } from './helpers';

test('specialist assigns a task, the child marks it done, the specialist sees it as done', async ({ page, request }) => {
  await linkThroughApi(request, TEACHER);
  const title = `Read for 20 minutes ${Date.now()}`;

  // 1. The linked teacher assigns a task to the child
  await login(page, TEACHER, '/specialist-dashboard');
  await page.goto('/tasks/assign');
  await page.getByLabel('Select Child').selectOption({ label: 'Can Demo' });
  await page.getByLabel('Task Title *').fill(title);
  await page.getByLabel('Development Area *').selectOption('language');
  await page.getByLabel('Due Date *').fill('2026-12-31');
  await page.getByRole('button', { name: 'Assign Task' }).click();
  await expect(page.getByLabel('Task Title *')).toHaveValue('');

  // 2. The child sees the task and marks it done
  await login(page, CHILD, '/child-dashboard');
  const task = page.getByRole('listitem').filter({ hasText: title });
  await expect(task).toBeVisible();
  await task.getByRole('button', { name: 'Mark as done' }).click();
  await expect(page.getByRole('heading', { name: /Done \(1\)/ })).toBeVisible();

  // 3. The teacher sees the task as done
  await login(page, TEACHER, '/specialist-dashboard');
  await page.goto('/tasks/assigned');
  await page.getByLabel('Select Child').selectOption({ label: 'Can Demo' });
  const assigned = page.getByRole('listitem').filter({ hasText: title });
  await expect(assigned).toContainText('Status: Done');
});
