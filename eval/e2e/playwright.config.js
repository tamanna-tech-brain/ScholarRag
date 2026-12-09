const fs = require('fs');
const { defineConfig } = require('@playwright/test');

const msedgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const useEdge = process.platform === 'win32' && fs.existsSync(msedgePath);

module.exports = defineConfig({
  testDir: './tests',
  timeout: 120000,
  expect: {
    timeout: 45000,
  },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:5173',
    headless: true,
    ...(useEdge ? { channel: 'msedge' } : {}),
    trace: 'retain-on-failure',
  },
});
