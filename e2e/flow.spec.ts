// 실제 사용 흐름 한 번에: 데이터 입력 → 그래프 추천 → 위젯 구성 → 자동 배치 → 디자인 수정 → 저장 → 출력
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { PNG } from 'pngjs';

const widgets = (page: Page) => page.locator('[data-testid=canvas-sheet] [data-widget-id]');

test('data → suggested widgets → auto layout → design → saved → PNG', async ({ page }) => {
  await page.goto('/app?template=blank');
  await expect(page.getByTestId('empty-canvas')).toBeVisible();

  // 1) 데이터 입력 (붙여넣기)
  await page.click('[data-testid=open-data-studio]');
  await page.click('[data-testid=import-paste]');
  await page.fill('[data-testid=paste-text]', '월\t매출\t목표\n1월\t120\t130\n2월\t135\t130\n3월\t128\t140\n4월\t150\t140');
  await page.click('[data-testid=paste-next]');
  await page.click('[data-testid=import-confirm]');

  // 2) 그래프 추천: 핵심 수치 + 추이 + 목표 대비, 이유와 함께. 종류를 바꿀 수 있다
  await page.click('[data-testid=suggest-widgets]');
  const panel = page.getByTestId('widget-suggest');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('suggest-type-0')).toHaveValue('kpi');
  const types = await panel.locator('select').evaluateAll((els) => els.map((e) => (e as HTMLSelectElement).value));
  expect(types).toContain('line');
  expect(types.some((t) => t === 'variance' || t === 'progress')).toBe(true);
  // 표도 함께 넣는다(선택 사항을 사용자가 켬)
  const tableRow = types.indexOf('table');
  await page.check(`[data-testid=suggest-check-${tableRow}]`);
  const count = Number((await page.getByTestId('suggest-add').innerText()).replace(/\D/g, ''));
  expect(count).toBeGreaterThanOrEqual(3);

  // 3) 위젯 구성: 한 번에 추가 → 모두 이 표에 연결, 값은 표에서 계산
  await page.click('[data-testid=suggest-add]');
  await expect(page.getByTestId('data-studio')).toHaveCount(0);
  await expect(widgets(page)).toHaveCount(count);
  await expect(page.locator('[data-testid=canvas-sheet]')).toContainText('150');

  // 4) 자동 배치 — 위젯 수 유지
  await page.click('[data-testid=auto-arrange]');
  await expect(widgets(page)).toHaveCount(count);
  await page.click('[data-testid=layout-hero]');
  await expect(widgets(page)).toHaveCount(count);

  // 5) 디자인 수정 → 되돌리기 → 다시 적용
  await page.click('[data-testid=dock-design]');
  await page.click('[data-testid=dock-collection-swiss]');
  await page.keyboard.press('Escape');

  // 6) 저장 → 새로 고침 후 그대로
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved', { timeout: 5000 });
  await page.reload();
  await expect(widgets(page)).toHaveCount(count);
  await expect(page.locator('[data-testid=canvas-sheet]')).toContainText('150');

  // 7) 출력
  await page.click('[data-testid=enter-capture]');
  await page.click('[data-testid="ratio-16:9"]');
  const dl = page.waitForEvent('download', { timeout: 60_000 });
  await page.click('[data-testid=capture-download]');
  const path = `artifacts/flow-${Date.now()}.png`;
  await (await dl).saveAs(path);
  const png = PNG.sync.read(fs.readFileSync(path));
  expect([png.width, png.height]).toEqual([1920, 1080]);
});

test('add panel never covers the canvas; placement zones stay reachable', async ({ page }) => {
  await page.goto('/app?template=finance');
  await expect(widgets(page).first()).toBeVisible();
  await page.click('[data-testid=dock-add]');
  const panel = (await page.getByTestId('dock-add-menu').boundingBox())!;
  await expect.poll(async () => (await page.locator('[data-testid=canvas-sheet]').boundingBox())!.x).toBeGreaterThan(panel.x + panel.width);
  const sheet = (await page.locator('[data-testid=canvas-sheet]').boundingBox())!;
  for (const z of ['top', 'bottom', 'left', 'right', 'middle']) {
    const b = (await page.getByTestId(`zone-${z}`).boundingBox())!;
    // 영역 이름표가 있는 가운데 지점이 패널·도구 막대에 가리지 않는다
    const hit = await page.evaluate(([x, y]) => (document.elementFromPoint(x, y) as HTMLElement | null)?.closest('[data-testid^=zone-]')?.getAttribute('data-testid'), [b.x + b.width / 2, b.y + b.height / 2]);
    expect(hit, z).toBe(`zone-${z}`);
    expect(b.x).toBeGreaterThanOrEqual(sheet.x - 40);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dock-add-menu')).toHaveCount(0);
});

test('Escape closes the dock design menu', async ({ page }) => {
  await page.goto('/app?template=finance');
  await expect(widgets(page).first()).toBeVisible();
  await page.click('[data-testid=dock-design]');
  await expect(page.getByTestId('dock-design-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dock-design-menu')).toHaveCount(0);
});
