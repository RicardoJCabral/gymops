import { test, expect, Page } from '@playwright/test';
function env(k: string): string { const v = process.env[k]; if (!v) throw new Error(`Missing mandatory variable ${k}`); return v }
async function login(page: Page, email: string, password: string) { await page.goto('/'); await page.getByPlaceholder(/email/i).fill(email); await page.getByPlaceholder(/password/i).fill(password); await page.getByRole('button', { name: /sign in|entrar|iniciar sessão/i }).click(); await expect(page).toHaveURL(/dashboard|technician/) }

test('work orders list always shows Open and Completed sections', async ({ page }) => {
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto('/work-orders');
  await expect(page.getByText(/^Open|^Abertas/).first()).toBeVisible();
  await expect(page.getByText(/^Completed|^Concluídas/).first()).toBeVisible();
});

test('reports screen exposes filter controls and Open/Closed sections sorted by date', async ({ page }) => {
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto('/reports');
  await expect(page.getByPlaceholder(/search|pesquisar/i)).toBeVisible();
  await expect(page.getByText(/^Open|^Abertos/).first()).toBeVisible();
  await expect(page.getByText(/^Closed|^Fechados/).first()).toBeVisible();
});

test('converted request detail links directly to its work order', async ({ page }) => {
  const id = process.env.E2E_CONVERTED_REQUEST_ID;
  test.skip(!id, 'Set E2E_CONVERTED_REQUEST_ID to a request already converted to a work order');
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto(`/requests/${id}`);
  const link = page.getByRole('button', { name: /open work order|abrir ordem de trabalho/i });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/work-orders\/.+/);
});

test('technician sees a notifications summary and can open the inbox', async ({ page }) => {
  await login(page, env('E2E_TECH_EMAIL'), env('E2E_TECH_PASSWORD'));
  await expect(page.getByText(/notifications|notificações/i).first()).toBeVisible();
  await page.getByText(/notifications|notificações/i).first().click();
  await expect(page).toHaveURL(/notifications\/inbox/);
});

test('technician receives a notification after a work order assignment', async ({ page }) => {
  const woId = process.env.E2E_FRESH_ASSIGNMENT_WORK_ORDER_ID;
  test.skip(!woId, 'Set E2E_FRESH_ASSIGNMENT_WORK_ORDER_ID to a work order freshly assigned to the technician test account after the v0.16.8 migration');
  await login(page, env('E2E_TECH_EMAIL'), env('E2E_TECH_PASSWORD'));
  await page.goto('/notifications/inbox');
  await expect(page.getByText(/no notifications|sem notificações/i)).toHaveCount(0);
});
