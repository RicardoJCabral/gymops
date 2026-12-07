import { test, expect } from '@playwright/test';

function requireEnv(key: string): string {
  const v = process.env[key];
  if (!v) throw new Error(`Missing mandatory E2E variable: ${key}`);
  return v;
}

test('equipment completes archive -> archived detail -> reactivate -> active -> QR lifecycle', async ({ page }) => {
  const email = requireEnv('E2E_MANAGER_EMAIL');
  const password = requireEnv('E2E_MANAGER_PASSWORD');
  const id = requireEnv('E2E_LIFECYCLE_ASSET_ID');
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: /sign in|iniciar sessão/i }).click();
  // Starting point: active equipment detail with history and a live permanent QR.
  await page.goto(`/equipment/${id}`);
  await expect(page.getByText(/Archived equipment|Equipamento arquivado/i)).toHaveCount(0);
  const history = page.getByText(/Maintenance history|Histórico de manutenção/i);
  await expect(history).toBeVisible();
  await expect(page.getByText(/Permanent equipment QR|QR permanente do equipamento/i)).toBeVisible();

  // Archive the equipment from the detail screen.
  await page.getByRole('button', { name: /Delete \/ archive equipment|Eliminar \/ arquivar equipamento/i }).click();
  await page.getByRole('button', { name: /^Confirm$|^Confirmar$/i }).click();
  await expect(page).toHaveURL(/equipment$/);
  await expect(page.getByText(/Archived equipment|Equipamentos arquivados/i)).toBeVisible();

  // Open the archived equipment detail directly: must not raise P0001 / Not authorized.
  await page.goto(`/equipment/${id}`);
  await expect(page.getByText(/P0001|not authorized/i)).toHaveCount(0);
  await expect(page.getByText(/Archived equipment|Equipamento arquivado/i)).toBeVisible();
  await expect(history).toBeVisible();
  await expect(page.getByText(/Permanent equipment QR|QR permanente do equipamento/i)).toHaveCount(0);

  // Reactivate: same asset identity, status returns to operational, history preserved.
  await page.getByRole('button', { name: /Reactivate equipment|Reativar equipamento/i }).click();
  await expect(page.getByText(/Archived equipment|Equipamento arquivado/i)).toHaveCount(0);
  await expect(history).toBeVisible();
  await expect(page.getByText(/operational|operacional/i).first()).toBeVisible();

  // Permanent QR becomes available again on the same equipment record.
  await expect(page.getByText(/Permanent equipment QR|QR permanente do equipamento/i)).toBeVisible();

  // Equipment list reflects the move back to active and out of archived.
  await page.goto('/equipment');
  await expect(page.getByText(/Active equipment|Equipamentos ativos/i)).toBeVisible();
});
