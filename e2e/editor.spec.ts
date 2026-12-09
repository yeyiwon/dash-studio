import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import fs from 'node:fs';

const canvasWidgets = (page: Page) => page.locator('[data-testid=canvas-sheet] [data-widget-id]');
const ICE = [0x3f, 0x84, 0xec];

/** 다른 위젯을 고르기 전에 선택을 해제한다(떠 있는 맥락 도구막대가 이웃 위젯을 덮을 수 있으므로) */
async function pick(page: Page, id: string) {
  await page.keyboard.press('Escape');
  await page.locator(`[data-testid=canvas-sheet] [data-widget-id=${id}]`).click();
}

async function open(page: Page) {
  await page.goto('/app');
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
    await page.goto('/app');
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
  await page.click('[data-testid=ctx-delete]');
  await expect(canvasWidgets(page)).toHaveCount(6);
  await canvasWidgets(page).first().click();
  await page.keyboard.press('Delete');
  await expect(canvasWidgets(page)).toHaveCount(5);
});

test('숫자 수정이 실제 그래프에 반영된다', async ({ page }) => {
  await open(page);
  // KPI: 12.8억 → 20억
  const kpi = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-1]');
  await pick(page, 'w-1');
  await page.fill('[data-testid=field-value]', '20');
  await expect(kpi).toContainText('20.0');
  await expect(kpi).toContainText('66.7%'); // (20-12)/12

  // Bar: 막대 높이가 값에 비례
  const bar = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-7]');
  await pick(page, 'w-7');
  await page.fill('[data-testid=field-series-value-0]', '4.5');
  const heights = await bar.locator('rect').evaluateAll((rs) => rs.map((r) => Number(r.getAttribute('height'))));
  const values = [4.5, 9.32, 9.48, 9.7, 9.61, 9.24];
  for (let i = 1; i < values.length; i++) expect(heights[i] / heights[0]).toBeCloseTo(values[i] / values[0], 2);
  await expect(bar).toContainText('4.5억');

  // Area: 경로가 바뀐다
  const area = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-5]');
  await pick(page, 'w-5');
  const before = await area.locator('path').nth(1).getAttribute('d');
  await page.fill('[data-testid=field-series-value-10]', '20');
  await expect.poll(() => area.locator('path').nth(1).getAttribute('d')).not.toBe(before);
  await expect(area).toContainText('20.0억');

  // Gauge: 채워진 분절 수가 진행률과 일치 (24분절)
  const gauge = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-3]');
  await pick(page, 'w-3');
  await page.fill('[data-testid=field-percent]', '50');
  await expect(gauge).toContainText('50.0%');
  const filled = await gauge.locator('path[fill="#8A73E8"]').count();
  expect(filled).toBe(12);

  // Progress: 단계 수 = 목표, 채움 = 현재
  const prog = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-4]');
  await pick(page, 'w-4');
  await page.fill('[data-testid=field-current]', '9');
  await expect(prog).toContainText('50.0%');
  expect(await prog.locator('rect[fill="#22A7A0"]').count()).toBe(9);

  // Donut: 항목 수 = 조각 수, 비율 텍스트
  const donut = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-6]');
  await pick(page, 'w-6');
  await expect(donut).toContainText('44.6%');
  await page.fill('[data-testid=field-segments-value-0]', '0.74');
  await expect(donut).toContainText('12.6%'); // 0.74 / (0.74+1.86+1.54+0.98+0.74) = 0.74 / 5.86
});

test('Variant 변경 시 데이터 보존', async ({ page }) => {
  await open(page);
  const kpi = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-1]');
  await pick(page, 'w-1');
  await page.fill('[data-testid=field-value]', '15.5');
  await page.click('[data-testid=variant-sparkline]');
  await expect(kpi.locator('svg path')).toHaveCount(2); // 증감 화살표 + 추이선
  await expect(kpi).toContainText('15.5');
  await page.click('[data-testid=variant-editorial]');
  await expect(kpi).toContainText('15.5');
  await expect(page.locator('[data-testid=field-value]')).toHaveValue('15.5');

  const bar = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-7]');
  await pick(page, 'w-7');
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
  await pick(page, 'w-1');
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
    // 위젯 표면: Pearl Optical 진주광(거의 흰색)
    const surface = px(hero.left + 120, hero.top + 14);
    for (const c of surface) expect(c).toBeGreaterThan(232);
    await ctx.close();
  }
});

test('Smart Capacity: 가득 차면 추가를 막고 안내한다 — 캔버스를 늘리거나 겹치지 않는다', async ({ page }) => {
  await open(page);
  let added = 0;
  // 들어갈 수 있는 종류를 골라 가며 공간이 찰 때까지 추가
  for (let i = 0; i < 60; i++) {
    if ((await page.getAttribute('[data-testid=dock-add]', 'data-full')) === 'true') break;
    const free = page.locator('[data-testid^=card-]:not(.full)').first();
    const type = (await free.getAttribute('data-testid'))!.replace('card-', '');
    await page.locator(`[data-testid=add-${type}]`).click({ force: true });
    added++;
  }
  await expect(page.locator('[data-testid=dock-add]')).toHaveAttribute('data-full', 'true');
  expect(added).toBeGreaterThan(0);
  // 캔버스는 그대로 1920×1080
  await expect(page.locator('[data-testid=canvas-sheet]')).toHaveAttribute('data-output', '1920x1080');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  const b = await boxes(page);
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) expect(overlaps(b[i], b[j])).toBe(false);
  // 더 추가하려 하면 안내 문구, 위젯 수는 그대로
  const n = await canvasWidgets(page).count();
  await page.locator('[data-testid=dock-add]').click({ force: true });
  await expect(page.locator('[data-testid=notice]')).toContainText('대시보드 공간이 가득 찼습니다');
  await expect(page.locator('[data-testid=full-banner]')).toBeVisible();
  await expect(canvasWidgets(page)).toHaveCount(n);
  await expect(page.locator('[data-testid=card-area]')).toContainText('공간 부족');
  await page.screenshot({ path: 'artifacts/capacity-full.png' });
  // 하나 지우면 다시 추가할 수 있다
  await pick(page, (await canvasWidgets(page).last().getAttribute('data-widget-id'))!);
  await page.click('[data-testid=ctx-delete]');
  await expect(canvasWidgets(page)).toHaveCount(n - 1);
  await expect(page.locator('[data-testid=dock-add]')).toHaveAttribute('data-full', 'false');
  const free = page.locator('[data-testid^=card-]:not(.full)').first();
  await page.locator(`[data-testid=add-${(await free.getAttribute('data-testid'))!.replace('card-', '')}]`).click({ force: true });
  await expect(canvasWidgets(page)).toHaveCount(n);
  const { png } = await exportPng(page);
  expect([png.width, png.height]).toEqual([1920, 1080]);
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

// ── Phase 02: 범용 위젯 배치·갤러리·직접 편집·출력 비율 ─────────────────
async function deleteLast(page: Page) {
  const n = await canvasWidgets(page).count();
  await canvasWidgets(page).last().click();
  await page.click('[data-testid=insp-delete]');
  await expect(canvasWidgets(page)).toHaveCount(n - 1);
}

test('위젯 1·2·3·5·8개: 겹침 없이 영역을 채우고, 같은 크기 카드 반복이 아니다', async ({ page }) => {
  await open(page);
  await page.click('[data-testid=add-kpi]');
  await expect(canvasWidgets(page)).toHaveCount(8);
  for (const n of [8, 5, 3, 2, 1]) {
    while ((await canvasWidgets(page).count()) > n) await deleteLast(page);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    const b = await boxes(page);
    expect(b).toHaveLength(n);
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) expect(overlaps(b[i], b[j]), `${n}개`).toBe(false);
    const sheet = (await page.locator('[data-testid=canvas-sheet]').boundingBox())!;
    const used = b.reduce((a, x) => a + x.w * x.h, 0);
    // 위젯이 몇 개든 그리드 영역(헤더·여백 제외)의 대부분을 채운다
    expect(used / (sheet.width * sheet.height), `${n}개 면적`).toBeGreaterThan(0.6);
    if (n >= 3) expect(new Set(b.map((x) => `${Math.round(x.w)}x${Math.round(x.h)}`)).size, `${n}개 크기 다양성`).toBeGreaterThan(1);
    await page.locator('[data-testid=canvas-sheet]').screenshot({ path: `artifacts/count-${n}.png` });
  }
});

test('갤러리: 디자인과 크기를 미리 보고 추가한다', async ({ page }) => {
  await open(page);
  await page.click('[data-testid=open-progress]');
  await expect(page.locator('[data-testid=gallery]')).toBeVisible();
  await page.click('[data-testid=gallery-variant-ring]');
  await page.click('[data-testid=gallery-size-large]');
  await page.screenshot({ path: 'artifacts/gallery-1440.png' });
  await page.click('[data-testid=gallery-add]');
  await expect(page.locator('[data-testid=gallery]')).toHaveCount(0);
  await expect(canvasWidgets(page)).toHaveCount(8);
  await expect(page.locator('[data-testid=variant-ring]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-testid=size-large]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-testid=ctx-size-large]')).toHaveAttribute('aria-checked', 'true');
  // 링 디자인이 실제로 그려진다 (원 2개: 트랙 + 진행)
  const sel = page.locator('[data-testid=canvas-sheet] [data-widget-type=progress]').last();
  await expect(sel.locator('circle')).toHaveCount(2);
});

test('드래그로 위치를 바꾸고, 핸들로 크기를 바꾸고, 고정한 위젯은 움직이지 않는다', async ({ page }) => {
  await open(page);
  const box = async (id: string) => (await page.locator(`[data-testid=canvas-sheet] [data-widget-id=${id}]`).boundingBox())!;
  const ids = await canvasWidgets(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-widget-id')!));
  const [a, z] = [ids[0], ids[ids.length - 1]];
  const A0 = await box(a);
  const Z0 = await box(z);
  // 1) 드래그: 첫 위젯을 마지막 위젯 위에 놓으면 순서가 바뀐다
  await page.mouse.move(A0.x + A0.width / 2, A0.y + A0.height / 2);
  await page.mouse.down();
  await page.mouse.move(A0.x + A0.width / 2 + 20, A0.y + A0.height / 2 + 20, { steps: 4 });
  await page.mouse.move(Z0.x + Z0.width / 2, Z0.y + Z0.height / 2, { steps: 12 });
  await expect(page.locator('[data-testid=drop-target]')).toBeVisible();
  await page.mouse.up();
  await page.waitForTimeout(800);
  const order = await canvasWidgets(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-widget-id')!));
  const A1 = await box(a);
  expect(A1.x !== A0.x || A1.y !== A0.y).toBe(true);
  expect(order).toContain(a);
  // 되돌리기
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(700);
  expect(await box(a)).toEqual(A0);

  // 2) 크기 핸들: 선택 후 오른쪽 아래 핸들을 끌면 '직접 조절'로 바뀌고 크기가 달라진다
  await page.locator(`[data-testid=canvas-sheet] [data-widget-id=${a}]`).click();
  const h = (await page.locator('[data-testid=resize-handle]').boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + 120, h.y + 60, { steps: 10 });
  await expect(page.locator('[data-testid=drag-ghost]')).toBeVisible();
  await page.mouse.up();
  await page.waitForTimeout(800);
  await expect(page.locator('[data-testid=context-toolbar]')).toContainText('직접 조절');
  const A2 = await box(a);
  expect(A2.width * A2.height).toBeGreaterThan(A0.width * A0.height);

  // 3) 고정: 고정한 뒤 위젯을 추가·삭제해도 자리가 그대로
  await page.click('[data-testid=ctx-pin]');
  await expect(page.locator('[data-testid=ctx-pin]')).toHaveAttribute('aria-pressed', 'true');
  const P = await box(a);
  await page.click('[data-testid=add-bar]');
  await page.click('[data-testid=add-kpi]');
  await page.waitForTimeout(800);
  expect(await box(a)).toEqual(P);
  await page.click('[data-testid=layout-hero]');
  await page.waitForTimeout(800);
  expect(await box(a)).toEqual(P);
  const b = await boxes(page);
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) expect(overlaps(b[i], b[j])).toBe(false);
  await page.screenshot({ path: 'artifacts/manual-edit-1440.png' });
});

test('Capture 출력 비율: 비율마다 다시 배치하고 그 크기 그대로 PNG를 만든다, 편집 배치는 보존', async ({ page }) => {
  await open(page);
  await page.waitForTimeout(800);
  const before = await boxes(page);
  await page.click('[data-testid=enter-capture]');
  for (const [id, w, h] of [
    ['1:1', 1600, 1600],
    ['a4-portrait', 1654, 2339],
    ['4:5', 1440, 1800],
  ] as const) {
    await page.click(`[data-testid="ratio-${id}"]`);
    await expect(page.locator('[data-testid=capture-sheet]')).toHaveAttribute('data-output', `${w}x${h}`);
    const cb = await page.$$eval('[data-testid=capture-sheet] [data-widget-id]', (els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      }),
    );
    expect(cb).toHaveLength(7);
    for (let i = 0; i < cb.length; i++) for (let j = i + 1; j < cb.length; j++) expect(overlaps(cb[i], cb[j]), id).toBe(false);
    await page.screenshot({ path: `artifacts/capture-${id.replace(':', 'x')}.png` });
    const { png } = await exportPng(page, '[data-testid=capture-download]');
    expect([png.width, png.height], id).toEqual([w, h]);
    const name = await page.evaluate(() => (window as unknown as { __lastExport: { fileName: string } }).__lastExport.fileName);
    expect(name).toContain(`_${w}x${h}_`);
  }
  // 사용자 지정
  await page.click('[data-testid=ratio-custom]');
  await page.fill('[data-testid=custom-width]', '2400');
  await page.press('[data-testid=custom-width]', 'Enter');
  await page.fill('[data-testid=custom-height]', '1000');
  await page.press('[data-testid=custom-height]', 'Enter');
  await expect(page.locator('[data-testid=capture-sheet]')).toHaveAttribute('data-output', '2400x1000');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-testid=capture-mode]')).toHaveCount(0);
  await page.waitForTimeout(900);
  expect(await boxes(page)).toEqual(before);
});

// ── 위젯 라이브러리 확장 · 템플릿 · 대시보드 스타일 ─────────────────
const NEW_TYPES = ['line', 'stacked', 'heatmap', 'table', 'checklist', 'text', 'clock', 'calendar', 'timeline', 'image'];

test('새 위젯 10종: 추가되고 겹치지 않으며, 데이터 수정이 반영되고, PNG로 나간다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await open(page);
  await page.click('[data-testid=new-menu]');
  await page.click('[data-testid=template-blank]');
  await expect(page.locator('[data-testid=empty-canvas]')).toBeVisible();
  for (const [i, t] of NEW_TYPES.entries()) {
    await page.click(`[data-testid=add-${t}]`);
    await expect(canvasWidgets(page)).toHaveCount(i + 1);
    await expect(page.locator(`[data-testid=canvas-sheet] [data-widget-type=${t}]`)).toHaveCount(1);
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  const b = await boxes(page);
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) expect(overlaps(b[i], b[j])).toBe(false);
  await page.screenshot({ path: 'artifacts/all-new-widgets.png' });

  // 체크리스트: 인스펙터에서 체크하면 위젯의 완료 수가 바뀐다
  const cl = page.locator('[data-testid=canvas-sheet] [data-widget-type=checklist]');
  await cl.click();
  await expect(cl).toContainText('2 / 4');
  await page.check('[data-testid=field-items-done-2]');
  await expect(cl).toContainText('3 / 4');
  // 선 그래프: 표의 값을 바꾸면 마지막 값 라벨이 바뀐다
  const ln = page.locator('[data-testid=canvas-sheet] [data-widget-type=line]');
  await ln.click();
  await page.fill('[data-testid=field-matrix-0-6]', '2000');
  await expect(ln).toContainText('2,000');
  // 표: 셀을 고치면 바로 보인다
  const tb = page.locator('[data-testid=canvas-sheet] [data-widget-type=table]');
  await tb.click();
  await page.fill('[data-testid=field-table-0-0]', '린넨 셔츠');
  await expect(tb).toContainText('린넨 셔츠');
  // 이미지: 내 기기에서 올린 파일이 data URL로 들어간다
  await page.keyboard.press('Escape');
  const im = page.locator('[data-testid=canvas-sheet] [data-widget-type=image]');
  await im.click();
  const png = new PNG({ width: 40, height: 30 });
  png.data.fill(200);
  await page.setInputFiles('[data-testid=field-src]', { name: 'a.png', mimeType: 'image/png', buffer: PNG.sync.write(png) });
  await expect(im.locator('img')).toHaveAttribute('src', /^data:image\/png/);
  // 시계는 실제 시각을 보여준다(오전/오후 + 시:분)
  await expect(page.locator('[data-testid=canvas-sheet] [data-widget-type=clock]')).toContainText(/(오전|오후)\s*\d{1,2}:\d{2}/);

  await page.keyboard.press('Escape');
  const out = (await page.getAttribute('[data-testid=canvas-sheet]', 'data-output'))!.split('x').map(Number);
  const { png: shot } = await exportPng(page);
  expect([shot.width, shot.height]).toEqual(out);
  expect(errors).toEqual([]);
});

test('템플릿: 개인 업무 · 데이터 분석은 새 프로젝트로 열리고 기존 프로젝트는 남는다', async ({ page }) => {
  await open(page);
  await page.click('[data-testid=new-menu]');
  await page.click('[data-testid=template-personal]');
  await expect(canvasWidgets(page)).toHaveCount(6);
  await expect(page.locator('[data-testid=canvas-sheet]')).toContainText('오늘의 작업 공간');
  await page.waitForTimeout(800);
  await page.locator('[data-testid=canvas-sheet]').screenshot({ path: 'artifacts/template-personal.png' });
  await page.click('[data-testid=new-menu]');
  await page.click('[data-testid=template-analytics]');
  await expect(canvasWidgets(page)).toHaveCount(6);
  await page.waitForTimeout(800);
  await page.locator('[data-testid=canvas-sheet]').screenshot({ path: 'artifacts/template-analytics.png' });
  // 템플릿은 덮어쓰지 않는다: My Studio에 세 프로젝트가 모두 있다
  await page.click('[data-testid=go-studio]');
  await expect(page.locator('[data-testid=project-card]')).toHaveCount(3);
  await page.locator('[data-testid=project-card]').filter({ has: page.locator('input[value*="재무"]') }).locator('[data-testid=open-project]').click();
  await expect(canvasWidgets(page)).toHaveCount(7);
  await expect(page.locator('[data-testid=canvas-sheet]')).toContainText('재무 월간 보고');
});

test('대시보드 스타일: 프리셋·곡률·간격·배경·숫자 굵기가 화면과 PNG에 반영된다', async ({ page }) => {
  await open(page);
  const radius = () => page.locator('[data-testid=canvas-sheet] [data-widget-id] > div').first().evaluate((e) => getComputedStyle(e).borderTopLeftRadius);
  await page.click('[data-testid=preset-editorial]');
  await expect.poll(radius).toBe('4px');
  const before = await boxes(page);
  await page.locator('[data-testid=style-gap]').fill('44');
  await page.waitForTimeout(900);
  const after = await boxes(page);
  expect(JSON.stringify(after)).not.toEqual(JSON.stringify(before));
  for (let i = 0; i < after.length; i++) for (let j = i + 1; j < after.length; j++) expect(overlaps(after[i], after[j])).toBe(false);
  await page.click('[data-testid=bg-white]');
  await page.click('[data-testid=num-light]');
  const w = await page.locator('[data-testid=canvas-sheet] [data-widget-type=kpi]').first().locator('span').filter({ hasText: /^\d/ }).first().evaluate((e) => getComputedStyle(e).fontWeight);
  expect(w).toBe('300');
  const { png } = await exportPng(page);
  expect([png.width, png.height]).toEqual([1920, 1080]);
  // 캔버스 위쪽 두 모서리 = 흰 배경 (위젯 그림자가 닿지 않는 곳)
  for (const [x, y] of [[5, 5], [1915, 5]]) {
    const i = (y * png.width + x) * 4;
    expect([png.data[i], png.data[i + 1], png.data[i + 2]]).toEqual([255, 255, 255]);
  }
  await page.click('[data-testid=undo]');
  await page.screenshot({ path: 'artifacts/style-editorial.png' });
});

// ── Phase 03: 편집 조작 체계 · 디자인 컬렉션 · 갤러리 교체 · 혼합 출력 ─────────
test('History Capsule: 기록 목록에서 원하는 시점으로 돌아간다', async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-testid=undo]')).toBeDisabled();
  await page.click('[data-testid=add-kpi]');
  await page.click('[data-testid=layout-hero]');
  await page.click('[data-testid=history-open]');
  const list = page.locator('[data-testid=history-list]');
  await expect(list).toContainText('핵심 숫자 추가');
  await expect(list).toContainText('배치: 강조');
  // 가장 오래된 항목(추가)으로 이동 → 강조 배치만 되돌아간다
  await list.getByText('핵심 숫자 추가').click();
  await expect(page.locator('[data-testid=layout-balanced]')).toHaveAttribute('aria-pressed', 'true');
  await expect(canvasWidgets(page)).toHaveCount(8);
  await expect(page.locator('[data-testid=redo]')).toBeEnabled();
});

test('Floating Dock: 도구 전환 · 위젯 추가 · 캔버스 기본 컬렉션 · 확대', async ({ page }) => {
  await open(page);
  await page.click('[data-testid=tool-hand]');
  await expect(page.locator('[data-testid=canvas-scroll]')).toHaveClass(/hand/);
  await page.keyboard.press('v');
  await expect(page.locator('[data-testid=tool-select]')).toHaveAttribute('aria-checked', 'true');
  await page.click('[data-testid=dock-add]');
  await page.click('[data-testid=dock-add-progress]', { modifiers: ['Shift'] });
  await expect(page.locator('[data-testid=gallery]')).toBeVisible();
  await page.click('[data-testid=gallery-variant-orbit]');
  await page.click('[data-testid=gallery-add]');
  await expect(canvasWidgets(page)).toHaveCount(8);
  // 캔버스 기본 컬렉션을 바꾸면 디자인을 따로 정하지 않은 위젯만 바뀐다 (데이터·배치 유지)
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  const before = await boxes(page);
  await page.click('[data-testid=dock-design]');
  await page.click('[data-testid=dock-collection-swiss]');
  await page.waitForTimeout(700);
  await expect(page.locator('[data-testid=canvas-sheet] [data-widget-id=w-1]')).toContainText('01');
  expect(await boxes(page)).toEqual(before);
  const z0 = await page.textContent('[data-testid=zoom-fit]');
  await page.click('[data-testid=zoom-in]');
  expect(await page.textContent('[data-testid=zoom-fit]')).not.toBe(z0);
});

test('맥락 도구막대: 복제 · 디자인 교체(데이터 유지) · 데이터 수정', async ({ page }) => {
  await open(page);
  await pick(page, 'w-1');
  await expect(page.locator('[data-testid=context-toolbar]')).toBeVisible();
  await page.click('[data-testid=ctx-duplicate]');
  await expect(canvasWidgets(page)).toHaveCount(8);
  await expect(page.locator('[data-testid=canvas-sheet]')).toContainText('당월 매출 사본');
  // 교체: 같은 데이터(12.8억)를 Chromatic 라임 큰 숫자로
  await pick(page, 'w-1');
  await page.click('[data-testid=open-replace]');
  await expect(page.locator('[data-testid=gallery]')).toContainText('디자인 교체');
  await page.click('[data-testid=gallery-collection-chromatic]');
  await page.click('[data-testid=gallery-color-lime]');
  await page.click('[data-testid=gallery-variant-large]');
  await page.click('[data-testid=gallery-add]');
  const kpi = page.locator('[data-testid=canvas-sheet] [data-widget-id=w-1]');
  await expect(kpi).toContainText('12.8');
  await expect(kpi).toContainText('당월 매출');
  const bg = await kpi.locator('> div').first().evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(bg).toBe('rgb(183, 227, 74)');
  await page.click('[data-testid=undo]');
  await expect.poll(() => kpi.locator('> div').first().evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe('rgb(183, 227, 74)');
  // 데이터 수정 → 인스펙터 데이터 영역으로
  await page.click('[data-testid=ctx-data]');
  await expect(page.locator('#insp-data :focus')).toHaveCount(1);
});

test('갤러리 카드를 캔버스로 끌어다 놓아 추가한다', async ({ page }) => {
  await open(page);
  await page.click('[data-testid=browse-orbital]');
  await page.locator('[data-testid=card-line]').dragTo(page.locator('[data-testid=canvas-sheet] [data-widget-id=w-3]'));
  await expect(canvasWidgets(page)).toHaveCount(8);
  const line = page.locator('[data-testid=canvas-sheet] [data-widget-type=line]');
  await expect(line).toHaveCount(1);
  const bg = await line.locator('> div').first().evaluate((e) => getComputedStyle(e).backgroundImage);
  expect(bg).toContain('rgb(26, 29, 42)'); // Orbital Dark 표면
});

test('혼합 디자인 · 10개 위젯: 겹침 없음, 화면과 PNG의 색이 일치', async ({ page }) => {
  await page.goto('/app?template=mixed');
  await expect(canvasWidgets(page)).toHaveCount(7);
  for (const t of ['donut', 'gauge', 'checklist']) await page.click(`[data-testid=add-${t}]`);
  await expect(canvasWidgets(page)).toHaveCount(10);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  const b = await boxes(page);
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) expect(overlaps(b[i], b[j])).toBe(false);
  await page.screenshot({ path: 'artifacts/mixed-10.png' });
  const { png } = await exportPng(page);
  // 각 위젯의 표면 색을 화면(DOM)에서 읽고, 같은 위치의 PNG 픽셀과 비교
  const probes = await page.$$eval('[data-testid=canvas-sheet] [data-widget-id]', (els) =>
    els.map((el) => {
      const h = el as HTMLElement;
      const card = h.firstElementChild as HTMLElement;
      return { id: h.dataset.widgetId!, x: parseFloat(h.style.left) + 10, y: parseFloat(h.style.top) + parseFloat(h.style.height) / 2, bg: getComputedStyle(card).backgroundColor };
    }),
  );
  let solid = 0;
  for (const p of probes) {
    const m = p.bg.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
    if (!m) continue; // 그라디언트 표면은 단색 비교에서 제외
    solid++;
    const i = (Math.round(p.y) * png.width + Math.round(p.x)) * 4;
    const d = Math.hypot(png.data[i] - +m[1], png.data[i + 1] - +m[2], png.data[i + 2] - +m[3]);
    expect(d, `${p.id} ${p.bg}`).toBeLessThan(24);
  }
  expect(solid).toBeGreaterThanOrEqual(3); // 라임·오렌지·옐로 컬러 면
});

// ── 추가 필수: 드래그 앤 드롭 · 크기 조절 제한 · 고정과 자동 배치 · 기록 · 캡처 배치 유지 ─────
const histCount = async (page: Page) => Number((await page.textContent('[data-testid=history-open]'))!.trim());
const rectOf = (page: Page, id: string) => page.locator(`[data-testid=canvas-sheet] [data-widget-id=${id}]`).evaluate((e) => ({ l: parseFloat((e as HTMLElement).style.left), t: parseFloat((e as HTMLElement).style.top), w: parseFloat((e as HTMLElement).style.width), h: parseFloat((e as HTMLElement).style.height) }));

test('드래그 앤 드롭: 들어 올림 · 실시간 미리보기 · 교환 · 무효 위치 복귀 · 기록 1건', async ({ page }) => {
  await open(page);
  const A0 = await rectOf(page, 'w-1');
  const B0 = await rectOf(page, 'w-2');
  const a = (await page.locator('[data-testid=canvas-sheet] [data-widget-id=w-1]').boundingBox())!;
  const b = (await page.locator('[data-testid=canvas-sheet] [data-widget-id=w-2]').boundingBox())!;
  const h0 = await histCount(page);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 30, a.y + a.height / 2 + 10, { steps: 5 });
  await expect(page.locator('[data-lifted]')).toHaveCount(1);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 15 });
  await expect(page.locator('[data-testid=drop-target]')).toHaveAttribute('data-valid', 'true');
  // 미리보기: 대상 위젯이 원래 자리로 미끄러져 온다 (드롭 전)
  await expect.poll(async () => (await rectOf(page, 'w-2')).l, { timeout: 3000 }).toBeCloseTo(A0.l, 0);
  await page.screenshot({ path: 'artifacts/dnd-preview.png' });
  await page.mouse.up();
  await page.waitForTimeout(900);
  expect(await rectOf(page, 'w-1')).toEqual(B0);
  expect(await rectOf(page, 'w-2')).toEqual(A0);
  expect(await histCount(page)).toBe(h0 + 1); // 이동 프레임이 아니라 결과 1건
  await page.click('[data-testid=undo]');
  await page.waitForTimeout(700);
  expect(await rectOf(page, 'w-1')).toEqual(A0);

  // 캔버스 밖에 놓으면 원래 자리로 돌아가고 기록이 늘지 않는다
  const h1 = await histCount(page);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 40, a.y + 40, { steps: 4 });
  await page.mouse.move(40, 600, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  expect(await rectOf(page, 'w-1')).toEqual(A0);
  expect(await histCount(page)).toBe(h1);

  // 고정된 위젯 위에는 놓을 수 없다 (빨간 미리보기 → 복귀)
  await pick(page, 'w-2');
  await page.click('[data-testid=ctx-pin]');
  await page.keyboard.press('Escape');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 40, a.y + 40, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await expect(page.locator('[data-testid=drop-target]')).toHaveAttribute('data-valid', 'false');
  await page.mouse.up();
  await page.waitForTimeout(800);
  expect(await rectOf(page, 'w-1')).toEqual(A0);
});

test('크기 조절: 키우면 주변이 재배치되고, 공간이 부족하면 제한, 되돌리기', async ({ page }) => {
  await open(page);
  await pick(page, 'w-5');
  const r0 = await rectOf(page, 'w-5');
  const h = (await page.locator('[data-testid=resize-handle]').boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + 60, h.y + 40, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  const r1 = await rectOf(page, 'w-5');
  expect(r1.w * r1.h).toBeGreaterThan(r0.w * r0.h);
  let bx = await boxes(page);
  for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) expect(overlaps(bx[i], bx[j])).toBe(false);
  // 캔버스보다 크게 끌어도 캔버스 밖으로 나가거나 겹치지 않는다
  const h2 = (await page.locator('[data-testid=resize-handle]').boundingBox())!;
  await page.mouse.move(h2.x + h2.width / 2, h2.y + h2.height / 2);
  await page.mouse.down();
  await page.mouse.move(h2.x + 900, h2.y + 700, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('[data-testid=notice]')).toBeVisible();
  await page.waitForTimeout(900);
  bx = await boxes(page);
  for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) expect(overlaps(bx[i], bx[j])).toBe(false);
  await expect(page.locator('[data-testid=canvas-sheet]')).toHaveAttribute('data-output', '1920x1080');
  // 크기 등급
  await page.click('[data-testid=ctx-size-wide]');
  await page.waitForTimeout(800);
  const rw = await rectOf(page, 'w-5');
  expect(rw.w / rw.h).toBeGreaterThan(2);
  // 되돌리기 3번 → 처음 크기
  for (let i = 0; i < 3; i++) await page.click('[data-testid=undo]');
  await page.waitForTimeout(800);
  expect(await rectOf(page, 'w-5')).toEqual(r0);
});

test('고정 위치·크기 고정이 있는 상태에서 자동 배치, 위젯 추가 시 기존 배치 유지', async ({ page }) => {
  await open(page);
  const before = await Promise.all(['w-1', 'w-2', 'w-3', 'w-4', 'w-5', 'w-6', 'w-7'].map((id) => rectOf(page, id)));
  // 추가: 한 칸만 나뉘고 나머지는 그대로
  await page.click('[data-testid=add-kpi]');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  const after = await Promise.all(['w-1', 'w-2', 'w-3', 'w-4', 'w-5', 'w-6', 'w-7'].map((id) => rectOf(page, id)));
  expect(after.filter((r, i) => JSON.stringify(r) !== JSON.stringify(before[i])).length).toBeLessThanOrEqual(1);
  // 고정 + 크기 고정
  await pick(page, 'w-1');
  await page.click('[data-testid=ctx-pin]');
  const P = await rectOf(page, 'w-1');
  await pick(page, 'w-5');
  await page.click('[data-testid=ctx-lock-size]');
  const L = await rectOf(page, 'w-5');
  await page.keyboard.press('Escape');
  await page.click('[data-testid=layout-hero]');
  await page.click('[data-testid=auto-arrange]');
  await page.waitForTimeout(900);
  expect(await rectOf(page, 'w-1')).toEqual(P);
  const L2 = await rectOf(page, 'w-5');
  expect([L2.w, L2.h]).toEqual([L.w, L.h]);
  const bx = await boxes(page);
  for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) expect(overlaps(bx[i], bx[j])).toBe(false);
});

test('캡처 모드: 진입해도 편집 배치 그대로, 비율을 바꿀 때만 출력용 배치', async ({ page }) => {
  await open(page);
  await pick(page, 'w-3');
  await page.click('[data-testid=ctx-size-large]');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  const edit = await page.$$eval('[data-testid=canvas-sheet] [data-widget-id]', (els) => els.map((e) => [e.getAttribute('data-widget-id'), (e as HTMLElement).style.left, (e as HTMLElement).style.top, (e as HTMLElement).style.width]).sort());
  await page.click('[data-testid=dock-capture]');
  await expect(page.locator('[data-testid=capture-sheet]')).toHaveAttribute('data-output', '1920x1080');
  const cap = await page.$$eval('[data-testid=capture-sheet] [data-widget-id]', (els) => els.map((e) => [e.getAttribute('data-widget-id'), (e as HTMLElement).style.left, (e as HTMLElement).style.top, (e as HTMLElement).style.width]).sort());
  expect(cap).toEqual(edit);
  await expect(page.locator('[data-testid=capture-sheet] .ds-sel, [data-testid=capture-sheet] .ds-resize, [data-testid=capture-sheet] .ds-ctx')).toHaveCount(0);
  const { png } = await exportPng(page, '[data-testid=capture-download]');
  expect([png.width, png.height]).toEqual([1920, 1080]);
  await page.click('[data-testid="ratio-1:1"]');
  await expect(page.locator('[data-testid=capture-sheet]')).toHaveAttribute('data-output', '1600x1600');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  const back = await page.$$eval('[data-testid=canvas-sheet] [data-widget-id]', (els) => els.map((e) => [e.getAttribute('data-widget-id'), (e as HTMLElement).style.left, (e as HTMLElement).style.top, (e as HTMLElement).style.width]).sort());
  expect(back).toEqual(edit);
});

test('유연한 드래그: 가장자리에 놓으면 앞·뒤에 끼워 넣기, 크기가 안 맞아도 옆으로, 캔버스 가장자리로 옮기기 · 기록 1건', async ({ page }) => {
  await page.goto('/app?template=finance');
  await expect(canvasWidgets(page).first()).toBeVisible();
  const bb = async (id: string) => (await page.locator(`[data-testid=canvas-sheet] [data-widget-id=${id}]`).boundingBox())!;
  const noOverlapNow = async () => {
    const bx = await boxes(page);
    for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) expect(overlaps(bx[i], bx[j])).toBe(false);
  };
  const n = await canvasWidgets(page).count();
  // 1) 큰 추이 그래프(w-4)를 작은 숫자 카드(w-1)의 왼쪽 가장자리에 → '앞에 넣기'
  const big = await bb('w-4');
  const small = await bb('w-1');
  const h0 = await histCount(page);
  await page.mouse.move(big.x + big.width / 2, big.y + big.height / 2);
  await page.mouse.down();
  await page.mouse.move(big.x + big.width / 2 + 30, big.y + big.height / 2 - 20, { steps: 4 });
  await page.mouse.move(small.x + 8, small.y + small.height / 2, { steps: 14 });
  await expect(page.getByTestId('drop-insert')).toHaveAttribute('data-label', '앞에 넣기');
  await page.mouse.up();
  await page.waitForTimeout(900);
  expect(await canvasWidgets(page).count()).toBe(n);
  await noOverlapNow();
  const moved = await bb('w-4');
  expect(moved.y).toBeLessThan(big.y); // 위쪽 줄로 올라왔다
  expect(await histCount(page)).toBe(h0 + 1);
  // 2) 캔버스 아래 가장자리로 → '맨 아래로'
  const s = (await page.locator('[data-testid=canvas-sheet]').boundingBox())!;
  const k = await bb('w-1');
  await page.mouse.move(k.x + k.width / 2, k.y + k.height / 2);
  await page.mouse.down();
  await page.mouse.move(k.x + k.width / 2 + 20, k.y + k.height / 2 + 20, { steps: 4 });
  await page.mouse.move(s.x + s.width / 2, s.y + s.height - 12, { steps: 14 });
  await expect(page.getByTestId('drop-insert')).toHaveAttribute('data-label', '맨 아래로');
  await page.mouse.up();
  await page.waitForTimeout(900);
  const k2 = await bb('w-1');
  expect(k2.y + k2.height).toBeGreaterThan(s.y + s.height * 0.8);
  await noOverlapNow();
  // 3) 되돌리기 두 번이면 처음 자리
  await page.click('[data-testid=undo]');
  await page.click('[data-testid=undo]');
  await page.waitForTimeout(800);
  expect(await bb('w-4')).toEqual(big);
});
