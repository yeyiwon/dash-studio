// 처음 쓰는 사람의 흐름: 접속 → 시작 방법 선택 → 데이터 입력 → 그래프 추가 → 디자인 변경 → 다운로드
import { expect, test } from '@playwright/test';
import fs from 'node:fs';

test.use({ storageState: { cookies: [], origins: [] } }); // 처음 방문한 브라우저

const W = (page: import('@playwright/test').Page) => page.locator('[data-testid=canvas-sheet] [data-widget-id]');

test('first visit: start screen with three ways, real previews; returning visit skips it', async ({ page }) => {
  await page.goto('/');
  await page.click('[data-testid=hero-start]');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  for (const w of ['start-template', 'start-data', 'start-blank']) await expect(page.getByTestId(w)).toBeVisible();
  await expect(page.locator('[data-testid=start-screen] .ld-dash')).toHaveCount(2);
  await page.click('[data-testid=start-template]');
  await page.click('[data-testid=start-tpl-sales]');
  await expect(W(page).first()).toBeVisible();
  // 다시 오면(프로젝트가 있으면) 시작 화면 없이 마지막 프로젝트
  await page.goto('/app');
  await expect(W(page).first()).toBeVisible();
  await expect(page.getByTestId('start-screen')).toHaveCount(0);
});

test('beginner flow: excel data → suggested graphs → design → download, counting clicks', async ({ page }) => {
  let actions = 0;
  const click = async (s: string) => (actions++, page.click(s));
  const t0 = Date.now();
  await page.goto('/app');
  await click('[data-testid=start-data]');
  await expect(page.getByTestId('data-studio')).toBeVisible();
  await click('[data-testid=import-paste]');
  actions++;
  await page.fill('[data-testid=paste-text]', '월\t매출\t목표\n7월\t124\t122\n8월\t121\t125\n9월\t129\t127\n10월\t133\t130\n11월\t138\t135');
  await click('[data-testid=paste-next]');
  await click('[data-testid=import-confirm]');
  await click('[data-testid=suggest-widgets]');
  await click('[data-testid=suggest-add]');
  await expect(W(page)).toHaveCount(3);
  // 위젯을 누르면 목적 설명과 '데이터' → '디자인' 순서, 고급 설정은 접혀 있다
  await click('[data-testid=canvas-sheet] [data-widget-id="w-2"]');
  await expect(page.locator('.ds-purpose')).toBeVisible();
  await expect(page.getByTestId('demo-guide')).toHaveCount(0); // 데이터에 연결된 위젯이라 '예시' 안내 없음
  await expect(page.getByTestId('insp-advanced')).not.toHaveAttribute('open', '');
  await click('[data-testid=color-coral]');
  // 다운로드: 용도로 고르기
  await click('[data-testid=enter-capture]');
  await click('[data-testid=use-report]');
  await expect(page.getByTestId('fmt-pdf')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('ratio-a4-landscape')).toHaveAttribute('aria-checked', 'true');
  const dl = page.waitForEvent('download', { timeout: 60_000 });
  await click('[data-testid=capture-download]');
  const f = `artifacts/beginner-${Date.now()}.pdf`;
  await (await dl).saveAs(f);
  expect(fs.readFileSync(f).subarray(0, 4).toString()).toBe('%PDF');
  fs.writeFileSync('artifacts/beginner.json', JSON.stringify({ actions, seconds: (Date.now() - t0) / 1000 }));
});

test('blank start opens the add panel grouped by purpose; example data is explained', async ({ page }) => {
  await page.goto('/app');
  await page.click('[data-testid=start-blank]');
  await expect(page.getByTestId('dock-add-menu')).toBeVisible();
  await expect(page.locator('.ds-add-group h4').first()).toContainText('핵심 숫자');
  await page.click('[data-testid=dock-add-kpi]');
  await page.click('[data-testid=canvas-sheet] [data-widget-id="w-1"]');
  await expect(page.getByTestId('demo-guide')).toContainText('예시');
});
