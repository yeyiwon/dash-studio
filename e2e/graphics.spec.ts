import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { PNG } from 'pngjs';

const canvasWidgets = (page: Page) => page.locator('[data-testid=canvas-sheet] [data-widget-id]');
async function boxes(page: Page) {
  return page.$$eval('[data-testid=canvas-sheet] [data-widget-id]', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-widget-id')!, x: r.x, y: r.y, w: r.width, h: r.height }; }));
}
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

test('그래프 견본: 같은 데이터로 8가지 구조, 겹침 없음, 값 일치, PNG 출력', async ({ page }) => {
  await page.goto('/app?template=chart-designs');
  await expect(canvasWidgets(page)).toHaveCount(8);
  await page.waitForTimeout(800);
  const bs = await boxes(page);
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) expect(overlaps(bs[i], bs[j])).toBe(false);
  // 모든 Variant가 최신 값 12.8억을 같은 숫자로 보여준다
  for (const w of await canvasWidgets(page).all()) await expect(w).toContainText('12.8억');
  // 순위는 큰 값부터
  const rank = page.locator('[data-testid=canvas-sheet] [data-widget-id]').filter({ hasText: 'Ranking' });
  const txt = await rank.innerText();
  expect(txt.indexOf('11월')).toBeLessThan(txt.indexOf('7월'));
  await page.click('[data-testid=enter-capture]');
  await page.click('[data-testid="ratio-16:9"]');
  const dl = page.waitForEvent('download', { timeout: 60_000 });
  await page.click('[data-testid=capture-download]');
  const p = `artifacts/p51-${Date.now()}.png`;
  await (await dl).saveAs(p);
  const png = PNG.sync.read(fs.readFileSync(p));
  expect([png.width, png.height]).toEqual([1920, 1080]);
  fs.copyFileSync(p, 'artifacts/p51-chart-designs-export.png');
});

test('보고 위젯: 워터폴 누적 · 트리맵 비중 · 콤보 축 · 상태 집계 · 상세 값', async ({ page }) => {
  await page.goto('/app?template=report-designs');
  await expect(canvasWidgets(page)).toHaveCount(9);
  const wf = page.locator('[data-testid=canvas-sheet] [data-widget-type=waterfall]');
  // 12.8 − 0.96 − 5.4 = 6.44억 → 6.4억, 6.44 − 3.8 + 0.42 = 3.06억 → 3.1억
  await expect(wf).toContainText('6.4억');
  await expect(wf).toContainText('3.1억');
  await expect(page.locator('[data-testid=canvas-sheet] [data-widget-type=treemap]')).toContainText('33.9%'); // 4.2 / 12.4
  await expect(page.locator('[data-testid=canvas-sheet] [data-widget-type=combo]')).toContainText('오른쪽 축');
  await expect(page.locator('[data-testid=canvas-sheet] [data-widget-type=status]')).toContainText('위험 1');
  await expect(page.locator('[data-testid=canvas-sheet] [data-widget-type=kpi]').first()).toContainText('106.7%');
  // Workspace 상세: 워터폴 누적 값
  await page.click('[data-testid=enter-workspace]');
  await page.locator('[data-testid=workspace-sheet] [data-widget-type=waterfall]').click();
  await expect(page.locator('[data-testid=ws-detail-table]')).toContainText('합계');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  // 디자인 교체: 데이터 유지
  await page.locator('[data-testid=canvas-sheet] [data-widget-type=treemap]').click();
  await page.click('[data-testid=variant-mosaic]');
  await expect(page.locator('[data-testid=canvas-sheet] [data-widget-type=treemap]')).toContainText('33.9%');
  await expect(page.locator('[data-testid=variant-mosaic]')).toHaveAttribute('aria-checked', 'true');
});

test('맥락 도구막대: 버튼 크기·세로 중앙 통일, 삭제 같은 크기, 캔버스 경계 안', async ({ page }) => {
  await page.goto('/app');
  await expect(canvasWidgets(page)).toHaveCount(7);
  const sheet = await page.locator('[data-testid=canvas-sheet]').boundingBox();
  for (const id of ['w-1', 'w-3']) {
    await page.keyboard.press('Escape');
    await page.locator(`[data-testid=canvas-sheet] [data-widget-id=${id}]`).click();
    await page.waitForTimeout(500);
    const bar = page.locator('[data-testid=context-toolbar]');
    const bb = (await bar.boundingBox())!;
    expect(bb.x).toBeGreaterThanOrEqual(sheet!.x - 1);
    expect(bb.x + bb.width).toBeLessThanOrEqual(sheet!.x + sheet!.width + 1);
    const btns = await bar.locator('button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { h: r.height, w: r.width, cy: r.top + r.height / 2, id: e.getAttribute('data-testid') }; }));
    const icons = btns.filter((b) => ['ctx-pin', 'ctx-lock-size', 'ctx-duplicate', 'ctx-replace', 'ctx-data', 'ctx-delete'].includes(b.id ?? ''));
    expect(icons).toHaveLength(6);
    const h0 = icons[0].h;
    for (const b of icons) {
      expect(Math.abs(b.h - h0)).toBeLessThan(0.6);
      expect(Math.abs(b.w - icons[0].w)).toBeLessThan(0.6);
    }
    const cy = btns.map((b) => b.cy);
    expect(Math.max(...cy) - Math.min(...cy)).toBeLessThan(1);
  }
  await page.locator('[data-testid=context-toolbar]').screenshot({ path: 'artifacts/p51-toolbar.png' });
});

test('뒤로가기·실행 취소 구분, 캡처 도구 그룹이 좁은 화면에서도 잘리지 않음', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/app');
  await expect(canvasWidgets(page)).toHaveCount(7);
  const back = await page.locator('[data-testid=go-studio]').boundingBox();
  expect(Math.round(back!.height)).toBe(36);
  await page.click('[data-testid=enter-capture]');
  const exit = await page.locator('[data-testid=exit-capture]').boundingBox();
  expect(Math.round(exit!.height)).toBe(36);
  // 모든 선택지가 화면 안에서 접근 가능(가로 스크롤 영역 포함)하고 글자가 12px 이상
  for (const id of ['ratio-canvas', 'ratio-a4-portrait', 'res-print', 'fmt-pdf', 'capture-download']) {
    const el = page.locator(`[data-testid=${id}]`);
    await el.scrollIntoViewIfNeeded();
    await expect(el).toBeInViewport();
    expect(parseFloat(await el.evaluate((e) => getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(12);
  }
  await page.screenshot({ path: 'artifacts/p51-capture-1024.png' });
});
