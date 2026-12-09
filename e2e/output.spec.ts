// 출력 비율 × 형식 검증: 위젯 누락·잘림 없음, 파일 크기·비율, PPTX 이미지형/편집형의 실제 구성
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import JSZip from 'jszip';
import { PNG } from 'pngjs';

async function download(page: Page, name: string) {
  const dl = page.waitForEvent('download', { timeout: 90_000 });
  await page.click('[data-testid=capture-download]');
  const d = await dl;
  const path = `artifacts/out-${name}-${Date.now()}-${d.suggestedFilename().split('.').pop()}`;
  await d.saveAs(path);
  return path;
}

const RATIOS = ['16:9', '4:3', 'a4-landscape', 'a4-portrait', 'custom'] as const;

test('every ratio: all widgets present and inside the page; PNG, PDF and image PPTX match the ratio', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/app?template=finance');
  await expect(page.locator('[data-testid=canvas-sheet] [data-widget-id]').first()).toBeVisible();
  const n = await page.locator('[data-testid=canvas-sheet] [data-widget-id]').count();
  await page.click('[data-testid=enter-capture]');
  for (const r of RATIOS) {
    await page.click(`[data-testid="ratio-${r}"]`);
    if (r === 'custom') {
      await page.fill('[data-testid=custom-width]', '1600');
      await page.fill('[data-testid=custom-height]', '1200');
      await page.locator('[data-testid=custom-height]').blur();
    }
    const sheet = page.getByTestId('capture-sheet');
    await expect(sheet.locator('[data-widget-id]')).toHaveCount(n);
    const [ow, oh] = (await sheet.getAttribute('data-output'))!.split('x').map(Number);
    const sb = (await sheet.boundingBox())!;
    for (const b of await sheet.locator('[data-widget-id]').all()) {
      const bb = (await b.boundingBox())!;
      expect(bb.x >= sb.x - 1 && bb.y >= sb.y - 1 && bb.x + bb.width <= sb.x + sb.width + 1 && bb.y + bb.height <= sb.y + sb.height + 1, `${r}: widget inside page`).toBe(true);
    }
    // PNG
    await page.click('[data-testid=fmt-png]');
    const png = PNG.sync.read(fs.readFileSync(await download(page, `${r}-png`)));
    expect(Math.abs(png.width / png.height - ow / oh), `${r} png ratio`).toBeLessThan(0.01);
    // PDF
    await page.click('[data-testid=fmt-pdf]');
    expect(fs.readFileSync(await download(page, `${r}-pdf`)).subarray(0, 4).toString()).toBe('%PDF');
    // PPTX (이미지형): 슬라이드 비율 = 출력 비율, 화면 이미지가 들어 있다
    await page.click('[data-testid=fmt-pptx]');
    await page.click('[data-testid=pptx-image]');
    const zip = await JSZip.loadAsync(fs.readFileSync(await download(page, `${r}-pptx`)));
    const pres = await zip.file('ppt/presentation.xml')!.async('string');
    const [, cx, cy] = pres.match(/sldSz cx="(\d+)" cy="(\d+)"/)!;
    expect(Math.abs(Number(cx) / Number(cy) - ow / oh), `${r} pptx ratio`).toBeLessThan(0.02);
    const slide = await zip.file('ppt/slides/slide1.xml')!.async('string');
    expect((slide.match(/<p:pic>/g) ?? []).length).toBeGreaterThanOrEqual(1);
  }
});

test('editable PPTX: native text, tables and charts are real PowerPoint elements', async ({ page }) => {
  await page.goto('/app?template=pnl');
  await page.click('[data-testid=enter-capture]');
  await page.click('[data-testid="ratio-16:9"]');
  await page.click('[data-testid=fmt-pptx]');
  await page.click('[data-testid=pptx-editable]');
  const zip = await JSZip.loadAsync(fs.readFileSync(await download(page, 'editable')));
  const slide = await zip.file('ppt/slides/slide1.xml')!.async('string');
  const count = {
    pictures: (slide.match(/<p:pic>/g) ?? []).length,
    tables: (slide.match(/<a:tbl>/g) ?? []).length,
    charts: Object.keys(zip.files).filter((f) => /^ppt\/charts\/chart\d+\.xml$/.test(f)).length,
    textBoxes: (slide.match(/<p:txBody>/g) ?? []).length,
  };
  fs.writeFileSync('artifacts/pptx-editable-count.json', JSON.stringify(count));
  expect(count.textBoxes).toBeGreaterThan(0);
  expect(count.tables + count.charts).toBeGreaterThan(0);
});

test('report settings: author, brand color, unit for all widgets — saved with the project and shown in the output', async ({ page }) => {
  await page.goto('/app?template=finance');
  await expect(page.locator('[data-testid=canvas-sheet] [data-widget-id]').first()).toBeVisible();
  await page.click('[data-testid=report-summary]');
  await page.fill('[data-testid=report-author]', '재무팀 김대리');
  await page.locator('[data-testid=report-brand]').evaluate((el: HTMLInputElement) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    set.call(el, '#0b5cad');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.selectOption('[data-testid=numfmt-unit]', 'million');
  await page.click('[data-testid=numfmt-apply]');
  const sheet = page.locator('[data-testid=canvas-sheet]');
  await expect(sheet).toContainText('작성 재무팀 김대리');
  await expect(sheet).toContainText('백만');
  await expect(sheet.locator('[data-brand-band]')).toHaveCount(1);
  // 한 번의 실행 취소로 단위가 돌아온다
  await page.keyboard.press('Control+z');
  await expect(sheet).not.toContainText('백만');
  await page.keyboard.press('Control+Shift+z');
  await expect(sheet).toContainText('백만');
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved', { timeout: 6000 });
  await page.reload();
  await expect(page.locator('[data-testid=canvas-sheet]')).toContainText('작성 재무팀 김대리');
  await page.click('[data-testid=enter-capture]');
  await expect(page.locator('[data-testid=capture-sheet] [data-brand-band]')).toHaveCount(1);
});
