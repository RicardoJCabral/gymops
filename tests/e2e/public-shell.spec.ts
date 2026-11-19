import { test,expect } from '@playwright/test';
test('unauthenticated visitor reaches sign in',async({page})=>{await page.goto('/');await expect(page.getByText('Welcome back')).toBeVisible();await expect(page.getByRole('button',{name:'Sign in'})).toBeVisible();await expect(page.getByText('Create account')).toBeVisible()});
test('invalid QR token reveals no asset data',async({page})=>{await page.goto('/report/not-a-valid-token');await expect(page.getByText('QR code unavailable')).toBeVisible();await expect(page.getByText(/organization_id|asset_id|gym_id/i)).toHaveCount(0)});
