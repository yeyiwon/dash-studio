import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    actionTimeout: 15_000,
    baseURL: 'http://localhost:3100',
    launchOptions: { executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' },
    acceptDownloads: true,
    // 기존 테스트는 '처음 방문 시작 화면'을 건너뛴 상태(이미 쓰던 사람)로 돈다. 시작 화면은 e2e/beginner.spec.ts에서 따로 검증
    storageState: 'e2e/state.json',
  },
  webServer: {
    command: 'npx next start -p 3100',
    url: 'http://localhost:3100',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
