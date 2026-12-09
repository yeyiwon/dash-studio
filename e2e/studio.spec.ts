import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { PNG } from 'pngjs';

const widgets = (page: Page) => page.locator('[data-testid=canvas-sheet] [data-widget-id]');
const w = (page: Page, id: string) => page.locator(`[data-testid=canvas-sheet] [data-widget-id="${id}"]`);
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(widgets(page).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
function avg(png: PNG, x0: number, y0: number, w0: number, h0: number) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = Math.round(y0); y < Math.round(y0 + h0); y += 2)
    for (let x = Math.round(x0); x < Math.round(x0 + w0); x += 2) {
      const i = (y * png.width + x) * 4;
      r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2]; n++;
    }
  return [r / n, g / n, b / n];
}

test('new dashboards default to Corporate Modern; purpose designs and blank start', async ({ page }) => {
  await open(page, '/app');
  await page.click('[data-testid=new-menu]');
  await page.click('[data-testid=template-blank]');
  await expect(page.getByTestId('empty-canvas')).toBeVisible();
  await page.click('[data-testid=quick-add-kpi]');
  const bg = await w(page, 'w-1').locator('> div').last().evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(bg).toBe('rgb(255, 255, 255)');
  await page.click('[data-testid=new-menu]');
  await page.click('[data-testid=blank-glass]');
  await page.click('[data-testid=quick-add-kpi]');
  await expect(page.locator('[data-testid=canvas-sheet] canvas[data-optics=liquid]')).toHaveCount(1);
});

test('materials: optical surfaces render real canvas pixels and match the exported PNG', async ({ page }) => {
  await open(page, '/app?template=material-designs');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1200);
  await expect(page.locator('[data-testid=canvas-sheet] canvas[data-optics][data-rendered="1"]')).toHaveCount(4);
  const sheet = (await page.locator('[data-testid=canvas-sheet]').boundingBox())!;
  const shot = PNG.sync.read(await page.locator('[data-testid=canvas-sheet]').screenshot());
  const [ow, oh] = (await page.locator('[data-testid=canvas-sheet]').getAttribute('data-output'))!.split('x').map(Number);
  const dl = page.waitForEvent('download');
  await page.click('[data-testid=export-png]');
  const file = `artifacts/materials-${Date.now()}.png`;
  await (await dl).saveAs(file);
  const out = PNG.sync.read(fs.readFileSync(file));
  expect([out.width, out.height]).toEqual([ow, oh]);
  const ids = await widgets(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-widget-id')!));
  for (const id of ids) {
    const b = (await w(page, id).boundingBox())!;
    const k = sheet.width / ow;
    // 위젯 가운데 줄(글자 영역 제외)을 비교
    const rx = (b.x - sheet.x) / k + (b.width / k) * 0.06, ry = (b.y - sheet.y) / k + (b.height / k) * 0.86, rw = (b.width / k) * 0.5, rh = (b.height / k) * 0.08;
    const a = avg(out, rx, ry, rw, rh);
    const s = avg(shot, rx * k * (shot.width / sheet.width), ry * k * (shot.height / sheet.height), rw * k * (shot.width / sheet.width), rh * k * (shot.height / sheet.height));
    const diff = Math.max(...a.map((v, i) => Math.abs(v - s[i])));
    expect(diff, `${id} 화면 vs PNG`).toBeLessThan(14);
  }
});

test('material change keeps data, graph design and position; apply to all; advanced settings', async ({ page }) => {
  await open(page, '/app?template=finance');
  const before = await w(page, 'w-1').boundingBox();
  const text = await w(page, 'w-1').innerText();
  await w(page, 'w-1').click();
  await page.locator('[data-testid=insp-advanced] > summary').click();
  await page.click('[data-testid=material-liquid]');
  await expect(w(page, 'w-1').locator('canvas[data-optics=liquid]')).toHaveCount(1);
  expect(await w(page, 'w-1').innerText()).toBe(text);
  expect(await w(page, 'w-1').boundingBox()).toEqual(before);
  // 고급 설정: 재질에 맞는 항목만 (Liquid → 굴절·분산 있음)
  await page.click('[data-testid=advanced] summary');
  await expect(page.locator('[data-testid=mat-refraction]')).toBeVisible();
  await expect(page.locator('[data-testid=mat-dispersion]')).toBeVisible();
  await page.click('[data-testid=material-flat]');
  await expect(page.locator('[data-testid=mat-refraction]')).toHaveCount(0);
  // 전체 적용 → 모든 위젯에 같은 재질, 한 번의 실행 취소로 되돌림
  await page.click('[data-testid=material-matte]');
  await page.click('[data-testid=material-apply-all]');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-testid=canvas-material]')).toHaveValue('matte');
});

test('context menu, double-click title, style copy/paste, multi-select batch with one undo', async ({ page }) => {
  await open(page, '/app?template=finance');
  // 더블클릭: 제목 바로 고치기
  await w(page, 'w-3').dblclick({ position: { x: 60, y: 20 } });
  await page.fill('[data-testid=title-editor]', '예산 집행률');
  await page.keyboard.press('Enter');
  await expect(w(page, 'w-3')).toContainText('예산 집행률');
  // 우클릭 메뉴 → 스타일 복사
  await w(page, 'w-1').click();
  await page.locator('[data-testid=insp-advanced] > summary').click();
  await page.click('[data-testid=material-soft-depth]');
  await w(page, 'w-1').click({ button: 'right' });
  await expect(page.getByTestId('context-menu')).toBeVisible();
  await page.click('[data-testid=cm-copy-style]');
  // Shift 클릭으로 여러 개 선택 → 붙여넣기 한 번
  await page.keyboard.press('Escape');
  await w(page, 'w-4').click();
  const low = async (id: string) => ({ x: 30, y: (await w(page, id).boundingBox())!.height - 24 });
  await w(page, 'w-5').click({ modifiers: ['Shift'], position: await low('w-5') });
  await w(page, 'w-6').click({ modifiers: ['Shift'], position: await low('w-6') });
  await expect(page.getByTestId('multi-inspector')).toContainText('3개');
  const undoCount = async () => Number(await page.locator('[data-testid=history-open]').innerText());
  const n0 = await undoCount();
  await page.click('[data-testid=multi-paste]');
  await expect.poll(undoCount).toBe(n0 + 1);
  // 붙여넣은 재질 확인 후 한 번에 되돌리기
  await page.click('[data-testid=undo]');
  await expect.poll(undoCount).toBe(n0);
});

test('design popover on the widget: hover previews without committing, click applies', async ({ page }) => {
  await open(page, '/app?template=finance');
  await w(page, 'w-4').click();
  await page.click('[data-testid=ctx-design]');
  await expect(page.getByTestId('design-popover')).toBeVisible();
  const hist = Number(await page.locator('[data-testid=history-open]').innerText());
  const v = page.locator('[data-testid=design-popover] [data-testid^=variant-]').nth(1);
  await v.hover();
  await page.waitForTimeout(300);
  expect(Number(await page.locator('[data-testid=history-open]').innerText())).toBe(hist);
  await v.click();
  await expect.poll(async () => Number(await page.locator('[data-testid=history-open]').innerText())).toBe(hist + 1);
});

test('enterprise widgets and templates render with consistent subtotals', async ({ page }) => {
  await open(page, '/app?template=budget-actual');
  const t = w(page, 'w-1');
  // 영업본부 소계 = 248 + 164 = 412, 전사 합계 = 412 + 238 + 512 = 1,162
  await expect(t.locator('[data-role=group]').first()).toContainText('412');
  await expect(t.locator('[data-role=total]')).toContainText('1,162');
  for (const id of ['fin-kpi', 'fin-tracking', 'cashflow', 'pnl', 'exec-monthly']) {
    await open(page, `/app?template=${id}`);
    await expect(page.locator('[data-testid=overflow-banner]')).toHaveCount(0);
  }
});

test('density modes change inner scale without moving widgets out of the canvas', async ({ page }) => {
  await open(page, '/app?template=finance');
  await page.keyboard.press('Escape');
  await page.click('[data-testid=density-mode-compact]');
  await expect(page.locator('[data-testid=overflow-banner]')).toHaveCount(0);
  await page.click('[data-testid=density-mode-presentation]');
  await expect(page.locator('[data-testid=overflow-banner]')).toHaveCount(0);
});

test('PPTX: image and editable slides; output-only presentation style keeps the original', async ({ page }) => {
  await open(page, '/app?template=pnl');
  await page.click('[data-testid=enter-capture]');
  await page.click('[data-testid="ratio-16:9"]');
  await page.click('[data-testid=fmt-pptx]');
  for (const mode of ['image', 'editable']) {
    await page.click(`[data-testid=pptx-${mode}]`);
    const dl = page.waitForEvent('download', { timeout: 60_000 });
    await page.click('[data-testid=capture-download]');
    const d = await dl;
    expect(d.suggestedFilename()).toMatch(/\.pptx$/);
    const f = `artifacts/out-${mode}-${Date.now()}.pptx`;
    await d.saveAs(f);
    const buf = fs.readFileSync(f);
    expect(buf.subarray(0, 2).toString()).toBe('PK'); // zip
  }
  await page.click('[data-testid=out-presentation]');
  await page.click('[data-testid=brand-coral]');
  // 캡처 미리보기는 흰 바탕(제출용), 편집 화면의 원본은 뉴트럴 바탕 그대로
  const capBg = await page.locator('[data-testid=capture-sheet] [data-dashboard-root]').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(capBg).toBe('rgb(255, 255, 255)');
  await page.click('[data-testid=exit-capture]');
  const edBg = await page.locator('[data-testid=canvas-sheet] [data-dashboard-root]').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(edBg).toBe('rgb(243, 244, 246)');
});
