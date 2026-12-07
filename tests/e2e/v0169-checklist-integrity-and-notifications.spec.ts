import { test, expect, Page } from '@playwright/test';
function env(k: string): string { const v = process.env[k]; if (!v) throw new Error(`Missing mandatory variable ${k}`); return v }
async function login(page: Page, email: string, password: string) { await page.goto('/'); await page.getByPlaceholder(/email/i).fill(email); await page.getByPlaceholder(/password/i).fill(password); await page.getByRole('button', { name: /sign in|entrar|iniciar sessão/i }).click(); await expect(page).toHaveURL(/dashboard|technician/) }

test('preventive screen offers "generate work order now" for an active plan', async ({ page }) => {
  const planId = process.env.E2E_ACTIVE_PM_PLAN_ID;
  test.skip(!planId, 'Set E2E_ACTIVE_PM_PLAN_ID to an active preventive maintenance plan id');
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto('/preventive');
  await expect(page.getByRole('button', { name: /generate work order now|gerar ordem de trabalho agora/i }).first()).toBeVisible();
});

test('preventive plan can generate a work order on demand and link to it', async ({ page }) => {
  const planId = process.env.E2E_ACTIVE_PM_PLAN_NO_OPEN_WO_ID;
  test.skip(!planId, 'Set E2E_ACTIVE_PM_PLAN_NO_OPEN_WO_ID to an active plan with no existing open/non-terminal work order');
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto('/preventive');
  const generateButton = page.getByRole('button', { name: /generate work order now|gerar ordem de trabalho agora/i }).first();
  await generateButton.click();
  await expect(page).toHaveURL(/\/work-orders\/.+/);
});

test('preventive plan can list the work orders it has generated', async ({ page }) => {
  const planId = process.env.E2E_PM_PLAN_WITH_GENERATED_WO_ID;
  test.skip(!planId, 'Set E2E_PM_PLAN_WITH_GENERATED_WO_ID to a plan that has already generated at least one work order');
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto('/preventive');
  await page.getByRole('button', { name: /view work orders|ver ordens de trabalho/i }).first().click();
  await expect(page.getByRole('link').first()).toBeVisible();
});

test('notification rule editor offers a specific-person recipient option', async ({ page }) => {
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto('/notifications');
  await expect(page.getByText(/notify a specific person instead|notificar uma pessoa específica/i)).toBeVisible();
});

test('closed request with an associated work order shows a direct link instead of reopen', async ({ page }) => {
  const id = process.env.E2E_CLOSED_REQUEST_WITH_WORK_ORDER_ID;
  test.skip(!id, 'Set E2E_CLOSED_REQUEST_WITH_WORK_ORDER_ID to a request that reached status=closed via work order completion');
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto(`/requests/${id}`);
  await expect(page.getByRole('button', { name: /open work order|abrir ordem de trabalho/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /reopen request|reabrir pedido/i })).toHaveCount(0);
});
