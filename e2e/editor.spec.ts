import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import fs from 'node:fs';

const canvasWidgets = (page: Page) => page.locator('[data-testid=canvas-sheet] [data-widget-id]');
const ICE = [0x3f, 0x84, 0xec];

async function open(page: Page) {
  await page.goto('/');
  await expect(canvasWidgets(page)).toHaveCount(7);
  await page.evaluate(() => document.fonts.ready);
}

async function boxes(page: Page) {
  return page.$$eval('[data-testid=canvas-sheet] [data-widget-id]', (els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { id: e.getAttribute('data-widget-id')!, x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );
}

function overlaps(a: { x: number; y: number; w: number; h: number }, b: typeof a) {
  return a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
}

async function exportPng(page: Page, selector = '[data-testid=export-png]') {
  const dl = page.waitForEvent('download', { timeout: 30_000 });
  await page.click(selector);
  const d = await dl;
  const path = `artifacts/export-${Date.now()}.png`;
  await d.saveAs(path);
  return { path, png: PNG.sync.read(fs.readFileSync(path)), name: d.suggestedFilename() };
}

test('위젯 6종 추가·삭제', async ({ page }) => {
  await open(page);
  for (const t of ['kpi', 'area', 'bar', 'donut', 'gauge', 'progress']) {
    await page.goto('/');
    await page.click(`[data-testid=add-${t}]`);
    await expect(canvasWidgets(page)).toHaveCount(8);
    const added = page.locator(`[data-testid=canvas-sheet] [data-widget-type=${t}]`).last();
    await expect(added).toBeVisible();
    await expect(page.locator('[data-testid=selection]')).toBeVisible();
    await page.click('[data-testid=insp-delete]');
    await expect(canvasWidgets(page)).toHaveCount(7);
  }
  // 오버레이 삭제 버튼과 키보드 Delete
  await canvasWidgets(page).first().click();
  await page.click('[data-testid=overlay-delete]');
  await expect(canvasWidgets(page)).toHaveCount(6);
  await canvasWidgets(page).first().click();
  await page.keyboard.press('Delete');
  await expect(canvasWidgets(page)).toHaveCount(5);
});

test('숫자 수정이 실제 그래프에 반영된다', async ({ page }) => {
  await open(page);
  // KPI: 12.8억 → 20억
  const kpi = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-1]');
  await kpi.click();
  await page.fill('[data-testid=field-value]', '20');
  await expect(kpi).toContainText('20.0');
  await expect(kpi).toContainText('66.7%'); // (20-12)/12

  // Bar: 막대 높이가 값에 비례
  const bar = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-7]');
  await bar.click();
  await page.fill('[data-testid=field-series-value-0]', '4.5');
  const heights = await bar.locator('rect').evaluateAll((rs) => rs.map((r) => Number(r.getAttribute('height'))));
  const values = [4.5, 9.32, 9.48, 9.7, 9.61, 9.24];
  for (let i = 1; i < values.length; i++) expect(heights[i] / heights[0]).toBeCloseTo(values[i] / values[0], 2);
  await expect(bar).toContainText('4.5억');

  // Area: 경로가 바뀐다
  const area = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-5]');
  await area.click();
  const before = await area.locator('path').nth(1).getAttribute('d');
  await page.fill('[data-testid=field-series-value-10]', '20');
  await expect.poll(() => area.locator('path').nth(1).getAttribute('d')).not.toBe(before);
  await expect(area).toContainText('20.0억');

  // Gauge: 채워진 분절 수가 진행률과 일치 (24분절)
  const gauge = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-3]');
  await gauge.click();
  await page.fill('[data-testid=field-percent]', '50');
  await expect(gauge).toContainText('50.0%');
  const filled = await gauge.locator('path[fill="#8A73E8"]').count();
  expect(filled).toBe(12);

  // Progress: 단계 수 = 목표, 채움 = 현재
  const prog = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-4]');
  await prog.click();
  await page.fill('[data-testid=field-current]', '9');
  await expect(prog).toContainText('50.0%');
  expect(await prog.locator('rect[fill="#22A7A0"]').count()).toBe(9);

  // Donut: 항목 수 = 조각 수, 비율 텍스트
  const donut = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-6]');
  await donut.click();
  await expect(donut).toContainText('44.6%');
  await page.fill('[data-testid=field-segments-value-0]', '0.74');
  await expect(donut).toContainText('12.6%'); // 0.74 / (0.74+1.86+1.54+0.98+0.74) = 0.74 / 5.86
});

test('Variant 변경 시 데이터 보존', async ({ page }) => {
  await open(page);
  const kpi = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-1]');
  await kpi.click();
  await page.fill('[data-testid=field-value]', '15.5');
  await page.click('[data-testid=variant-sparkline]');
  await expect(kpi.locator('svg path')).toHaveCount(2); // 증감 화살표 + 추이선
  await expect(kpi).toContainText('15.5');
  await page.click('[data-testid=variant-editorial]');
  await expect(kpi).toContainText('15.5');
  await expect(page.locator('[data-testid=field-value]')).toHaveValue('15.5');

  const bar = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-7]');
  await bar.click();
  await page.click('[data-testid=variant-horizontal]');
  await expect(bar).toContainText('9.7억');
  await page.click('[data-testid=variant-vertical]');
  await expect(bar).toContainText('9.7억');
});

test('자동 배치 3종: 서로 다르고 겹치지 않으며 캔버스 안에 있다', async ({ page }) => {
  await open(page);
  const sheet = await page.locator('[data-testid=canvas-sheet]').boundingBox();
  const seen = new Set<string>();
  for (const m of ['balanced', 'hero', 'compact', 'balanced']) {
    await page.click(`[data-testid=layout-${m}]`);
    await page.waitForTimeout(700); // 스프링 전환 종료 대기
    const bs = await boxes(page);
    expect(bs).toHaveLength(7);
    for (const b of bs) {
      expect(b.x).toBeGreaterThanOrEqual(sheet!.x - 0.5);
      expect(b.y).toBeGreaterThanOrEqual(sheet!.y - 0.5);
      expect(b.x + b.w).toBeLessThanOrEqual(sheet!.x + sheet!.width + 0.5);
      expect(b.y + b.h).toBeLessThanOrEqual(sheet!.y + sheet!.height + 0.5);
    }
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) expect(overlaps(bs[i], bs[j]), `${m}: ${bs[i].id}/${bs[j].id}`).toBe(false);
    seen.add(JSON.stringify(bs.map((b) => [b.id, Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h)])));
    await page.screenshot({ path: `artifacts/layout-${m}.png` });
  }
  expect(seen.size).toBe(3); // balanced 두 번 → 같은 결과
});

test('실행 취소 / 다시 실행', async ({ page }) => {
  await open(page);
  await page.click('[data-testid=add-donut]');
  await expect(canvasWidgets(page)).toHaveCount(8);
  await page.click('[data-testid=layout-hero]');
  await page.click('[data-testid=undo]');
  await expect(page.locator('[data-testid=layout-balanced]')).toHaveAttribute('aria-pressed', 'true');
  await page.click('[data-testid=undo]');
  await expect(canvasWidgets(page)).toHaveCount(7);
  await page.click('[data-testid=redo]');
  await expect(canvasWidgets(page)).toHaveCount(8);
  await page.locator('[data-testid=canvas-sheet]').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ControlOrMeta+z');
  await expect(canvasWidgets(page)).toHaveCount(7);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(canvasWidgets(page)).toHaveCount(8);
});

test('패널 접기·펼치기: 캔버스를 침범하지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const w0 = (await page.locator('[data-testid=canvas-sheet]').boundingBox())!.width;
  await page.click('[data-testid=toggle-library]');
  await page.click('[data-testid=toggle-inspector]');
  await page.waitForTimeout(400);
  const w1 = (await page.locator('[data-testid=canvas-sheet]').boundingBox())!.width;
  expect(w1).toBeGreaterThan(w0);
  await expect(page.locator('[data-testid=widget-search]')).toBeHidden();
  await page.click('[data-testid=toggle-library]');
  await page.click('[data-testid=toggle-inspector]');
  await page.waitForTimeout(400);
  await expect(page.locator('[data-testid=widget-search]')).toBeVisible();
  const lib = (await page.locator('.ds-lib').boundingBox())!;
  const insp = (await page.locator('.ds-insp').boundingBox())!;
  const sheet = (await page.locator('[data-testid=canvas-sheet]').boundingBox())!;
  expect(sheet.x).toBeGreaterThanOrEqual(lib.x + lib.width);
  expect(sheet.x + sheet.width).toBeLessThanOrEqual(insp.x);
});

test('Capture Mode: 편집 UI 제거, 복귀 후 상태 유지', async ({ page }) => {
  await open(page);
  await page.click('[data-testid=layout-hero]');
  const kpi = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-1]');
  await kpi.click();
  await page.fill('[data-testid=field-value]', '13.4');
  await page.click('[data-testid=variant-sparkline]');
  await page.waitForTimeout(800); // 배치 전환 애니메이션 종료
  const before = await boxes(page);

  await page.click('[data-testid=enter-capture]');
  const cap = page.locator('[data-testid=capture-mode]');
  await expect(cap).toBeVisible();
  // 결과물 안에 편집 UI가 없다
  const sheet = cap.locator('[data-testid=capture-sheet]');
  await expect(sheet.locator('[data-render-mode=capture]')).toBeVisible();
  await expect(sheet.locator('.ds-sel, [data-editor-only], button, input')).toHaveCount(0);
  await expect(sheet.locator('[data-widget-id]')).toHaveCount(7);
  // 화면에서 편집 UI가 가려져 있다 (캡처 레이어가 최상단)
  const topEl = await page.evaluate(() => document.elementFromPoint(20, 20)?.closest('[data-testid=capture-mode]') !== null);
  expect(topEl).toBe(true);
  await page.screenshot({ path: 'artifacts/capture-mode-1440.png' });

  await page.keyboard.press('Escape');
  await expect(cap).toBeHidden();
  await expect(kpi).toContainText('13.4');
  await expect(page.locator('[data-testid=layout-hero]')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(300);
  expect(await boxes(page)).toEqual(before);
});

test('PNG Export: DPR·viewport·확대율과 무관하게 1920×1080, 편집 UI 미포함', async ({ browser }) => {
  for (const cfg of [
    { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, zoom: 'zoom-in' },
    { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, zoom: 'zoom-out' },
  ]) {
    const ctx = await browser.newContext({ viewport: cfg.viewport, deviceScaleFactor: cfg.deviceScaleFactor, acceptDownloads: true });
    const page = await ctx.newPage();
    await open(page);
    await page.click(`[data-testid=${cfg.zoom}]`);
    await page.click(`[data-testid=${cfg.zoom}]`);
    // 위젯을 선택한 상태로 출력 → 선택 테두리가 PNG에 없어야 한다
    await page.locator('[data-testid=canvas-sheet] [data-widget-id=w-5]').click();
    await expect(page.locator('[data-testid=selection]')).toBeVisible();
    const fontsOk = await page.evaluate(() => document.fonts.check('700 16px "Pretendard Variable"', '재무'));
    expect(fontsOk).toBe(true);
    const { png } = await exportPng(page);
    // 실제 a[download]에 지정한 파일명. (Node Playwright 1.65는 한글 blob 다운로드 이름을 'download'로 보고하는 문제가 있어
    // 앱이 기록한 이름으로 확인한다. Python Playwright 1.63 + 같은 Chrome에서는 한글 이름 그대로 저장됨을 별도로 확인했다.)
    const fileName = await page.evaluate(() => (window as unknown as { __lastExport: { fileName: string } }).__lastExport.fileName);
    expect(fileName).toMatch(/^11월 재무 월간 보고_1920x1080_\d{8}\.png$/);
    expect(png.width).toBe(1920);
    expect(png.height).toBe(1080);
    await expect(page.locator('[data-testid=export-done]')).toContainText('1920×1080px 확인됨');

    // 선택 테두리 위치(영역 차트 왼쪽 바깥 4px)의 픽셀이 아이스 블루가 아니어야 한다
    const hero = await page.evaluate(() => {
      const el = document.querySelector('[data-testid=canvas-sheet] [data-widget-id=w-5]') as HTMLElement;
      return { left: parseFloat(el.style.left), top: parseFloat(el.style.top), height: parseFloat(el.style.height) };
    });
    const px = (x: number, y: number) => {
      const i = (Math.round(y) * png.width + Math.round(x)) * 4;
      return [png.data[i], png.data[i + 1], png.data[i + 2]];
    };
    const ring = px(hero.left - 4, hero.top + hero.height / 2);
    const dist = Math.hypot(ring[0] - ICE[0], ring[1] - ICE[1], ring[2] - ICE[2]);
    expect(dist).toBeGreaterThan(80);
    // 배경색 (#F2F3F7 근처) 과 위젯 표면 흰색
    const bg = px(1900, 600);
    expect(bg[0]).toBeGreaterThan(225);
    const surface = px(hero.left + 30, hero.top + hero.height - 10);
    expect(surface).toEqual([255, 255, 255]);
    await ctx.close();
  }
});

test('공간 부족: 표시하고 내보내기를 막는다', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 8; i++) await page.click('[data-testid=add-area]');
  await expect(page.locator('[data-testid=overflow-banner]')).toBeVisible();
  await page.click('[data-testid=export-png]');
  await expect(page.locator('[data-testid=export-error]')).toContainText('내보내지 않았습니다');
  await page.screenshot({ path: 'artifacts/overflow-1440.png' });
});

test('3종 데스크톱 해상도: 가로 스크롤 없음, 패널이 캔버스를 침범하지 않음', async ({ page }) => {
  for (const [w, h] of [
    [1440, 900],
    [1920, 1080],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await open(page);
    await page.locator('[data-testid=canvas-sheet] [data-widget-id=w-1]').click();
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(w);
    const lib = (await page.locator('.ds-lib').boundingBox())!;
    const insp = (await page.locator('.ds-insp').boundingBox())!;
    const sheet = (await page.locator('[data-testid=canvas-sheet]').boundingBox())!;
    expect(sheet.x).toBeGreaterThanOrEqual(lib.x + lib.width);
    expect(sheet.x + sheet.width).toBeLessThanOrEqual(insp.x);
    // 툴바 버튼이 한 줄에 있다
    const tops = await page.$$eval('.ds-top button', (bs) => bs.filter((b) => (b as HTMLElement).offsetParent).map((b) => Math.round(b.getBoundingClientRect().top + b.getBoundingClientRect().height / 2)));
    expect(new Set(tops.map((t) => Math.round(t / 4))).size).toBe(1);
    await page.screenshot({ path: `artifacts/editor-${w}x${h}.png` });
  }
});

test('모바일: 미리보기와 Capture Mode 표시', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await open(page);
  const sheet = (await page.locator('[data-testid=canvas-sheet]').boundingBox())!;
  expect(sheet.width).toBeGreaterThan(300);
  expect(sheet.x + sheet.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: 'artifacts/mobile-editor.png' });
  await page.click('[data-testid=enter-capture]');
  await expect(page.locator('[data-testid=capture-sheet]')).toBeVisible();
  await page.screenshot({ path: 'artifacts/mobile-capture.png' });
  await ctx.close();
});

test('reduced-motion: 배치 전환이 즉시 반영된다', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await open(page);
  await page.click('[data-testid=layout-hero]');
  const a = await boxes(page);
  await page.waitForTimeout(600);
  const b = await boxes(page);
  expect(a).toEqual(b);
  await ctx.close();
});
