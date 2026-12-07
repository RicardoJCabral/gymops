import { test,expect } from '@playwright/test';

test('unauthenticated visitor reaches localized sign in',async({page})=>{
  await page.goto('/');
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.getByRole('button',{name:/Sign in|Iniciar sessão/})).toBeVisible();
});

test('invalid QR token is safe and never exposes an actionable report form',async({page})=>{
  await page.goto('/report/not-a-valid-token');
  await page.waitForLoadState('networkidle').catch(()=>{});
  const body=page.locator('body');
  await expect(body).not.toContainText(/organization_id|asset_id|gym_id/i);
  await expect(page.getByRole('button',{name:/Submit maintenance request|Submeter pedido de manutenção/})).toHaveCount(0);
  await expect(page.getByText(/What is wrong|Qual é o problema/i)).toHaveCount(0);
});
