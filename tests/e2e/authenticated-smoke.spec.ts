import { test,expect } from '@playwright/test';
const email=process.env.E2E_ADMIN_EMAIL;const password=process.env.E2E_ADMIN_PASSWORD;
test.skip(!email||!password,'E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD are required');
test('admin can sign in and see dashboard navigation',async({page})=>{await page.goto('/');await page.getByPlaceholder('Email').fill(email!);await page.getByPlaceholder('Password').fill(password!);await page.getByRole('button',{name:'Sign in'}).click();await expect(page.getByText('Maintenance at a glance')).toBeVisible();await expect(page.getByText('Equipment',{exact:true})).toBeVisible();await expect(page.getByText('Work orders',{exact:true})).toBeVisible();await expect(page.getByText('Team & access',{exact:true})).toBeVisible()});
