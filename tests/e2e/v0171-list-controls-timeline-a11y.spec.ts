import { test, expect, Page } from '@playwright/test';
function env(k: string): string { const v = process.env[k]; if (!v) throw new Error(`Missing mandatory variable ${k}`); return v }
async function login(page: Page, email: string, password: string) { await page.goto('/'); await page.getByPlaceholder(/email/i).fill(email); await page.getByPlaceholder(/password/i).fill(password); await page.getByRole('button', { name: /sign in|entrar|iniciar sessão/i }).click(); await expect(page).toHaveURL(/dashboard|technician/) }

test('equipment list filters persist across navigation away and back', async ({ page }) => {
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto('/equipment');
  const search = page.getByPlaceholder(/search|pesquisar/i);
  await search.fill('treadmill');
  await page.goto('/dashboard');
  await page.goto('/equipment');
  await expect(page.getByPlaceholder(/search|pesquisar/i)).toHaveValue('treadmill');
});

test('preventive list exposes ListControls filter/sort chips with accessible roles', async ({ page }) => {
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto('/preventive');
  await expect(page.getByPlaceholder(/search|pesquisar/i)).toBeVisible();
  const chip = page.getByRole('button', { name: /all|todos/i }).first();
  await expect(chip).toBeVisible();
  await expect(chip).toHaveAttribute('aria-selected', /true|false/);
});

test('equipment detail renders a lifecycle timeline section', async ({ page }) => {
  const id = process.env.E2E_ASSET_WITH_LIFECYCLE_ID;
  test.skip(!id, 'Set E2E_ASSET_WITH_LIFECYCLE_ID to an asset that has been archived/reactivated/status-changed at least once');
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto(`/equipment/${id}`);
  await expect(page.getByText(/equipment timeline|linha do tempo do equipamento/i)).toBeVisible();
});

test('selectable status chip reflects selection via accessible state', async ({ page }) => {
  await login(page, env('E2E_MANAGER_EMAIL'), env('E2E_MANAGER_PASSWORD'));
  await page.goto('/equipment');
  const chip = page.getByRole('button', { name: /operational/i }).first();
  await chip.click();
  await expect(chip).toHaveAttribute('aria-selected', 'true');
});
