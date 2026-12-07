import { defineConfig,devices } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',fullyParallel:false,forbidOnly:!!process.env.CI,retries:process.env.CI?2:0,workers:process.env.CI?1:undefined,
  reporter:process.env.CI?[['html',{open:'never'}],['list']]:'html',
  use:{baseURL:process.env.E2E_BASE_URL||'http://127.0.0.1:8081',trace:'on-first-retry',screenshot:'only-on-failure',video:'retain-on-failure'},
  webServer:process.env.E2E_BASE_URL?undefined:{command:'npm run dev:web',url:'http://127.0.0.1:8081',reuseExistingServer:!process.env.CI,timeout:120000},
  projects:[{name:'chromium',use:{...devices['Desktop Chrome']}},{name:'mobile-chrome',use:{...devices['Pixel 7']}}]
});
