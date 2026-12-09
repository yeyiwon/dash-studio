import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { PNG } from 'pngjs';

const canvasWidgets = (page: Page) => page.locator('[data-testid=canvas-sheet] [data-widget-id]');
const w = (page: Page, id: string) => page.locator(`[data-testid=canvas-sheet] [data-widget-id="${id}"]`);

async function open(page: Page, path = '/app') {
  await page.goto(path);
  await expect(canvasWidgets(page).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
async function pick(page: Page, id: string) {
  await page.keyboard.press('Escape');
  await w(page, id).click();
}
async function boxes(page: Page) {
  return page.$$eval('[data-testid=canvas-sheet] [data-widget-id]', (els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { id: e.getAttribute('data-widget-id')!, x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );
}
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
async function noOverlap(page: Page) {
  const bs = await boxes(page);
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) expect(overlaps(bs[i], bs[j]), `${bs[i].id} × ${bs[j].id}`).toBe(false);
}
async function download(page: Page, selector: string, ext: string) {
  const dl = page.waitForEvent('download', { timeout: 60_000 });
  await page.click(selector);
  const d = await dl;
  const path = `artifacts/p5-${Date.now()}.${ext}`;
  await d.saveAs(path);
  return path;
}
/** JPEG 픽셀 크기 (SOF 마커) */
function jpegSize(buf: Buffer) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return null;
    const m = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xc2) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return null;
}
function pdfInfo(path: string) {
  const s = fs.readFileSync(path).toString('latin1');
  const boxes = [...s.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const imgs = [...s.matchAll(/\/Width (\d+) \/Height (\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  return { head: s.slice(0, 8), pages: boxes.length, boxes, imgs, eof: s.trimEnd().endsWith('%%EOF') };
}

test('정보 위계: 비교 기준·개선/악화 글자·퍼센트포인트', async ({ page }) => {
  await open(page);
  await expect(w(page, 'w-1')).toContainText('개선');
  await expect(w(page, 'w-1')).toContainText('전월');
  await pick(page, 'w-1');
  await page.selectOption('[data-testid=field-basis]', 'yoy');
  await expect(w(page, 'w-1')).toContainText('전년 동기');
  // 퍼센트 지표는 %p
  await page.selectOption('[data-testid=field-kind]', 'percent');
  await page.locator('[data-testid=field-value]').fill('12.5');
  await page.locator('[data-testid=field-value]').press('Enter');
  await page.locator('[data-testid=field-previous]').fill('10');
  await page.locator('[data-testid=field-previous]').press('Enter');
  await expect(w(page, 'w-1')).toContainText('2.5%p');
});

test('실적 vs 계획 위젯: 상태 글자·요약표·비용 방향', async ({ page }) => {
  await open(page);
  await pick(page, 'w-3');
  await page.click('[data-testid=insp-delete]');
  await page.click('[data-testid=add-variance]');
  const v = page.locator('[data-testid=canvas-sheet] [data-widget-type=variance]');
  await expect(v).toBeVisible();
  await expect(v).toContainText('106.7%'); // 1,280 / 1,200
  await expect(v).toContainText('목표 대비');
  await page.click('[data-testid=variant-table]');
  await expect(v).toContainText('달성');
  await expect(v).toContainText('미달');
  await page.selectOption('[data-testid=field-polarity]', 'down-good');
  await expect(v).toContainText('예산 내');
  await expect(v).toContainText('초과');
  await page.waitForTimeout(800);
  await noOverlap(page);
  await page.locator('[data-testid=canvas-sheet]').screenshot({ path: 'artifacts/p5-variance.png' });
});

test('레이아웃 틀 4종: 위젯 그대로·겹침 없음·실행 취소, 고정 위젯은 보호, 테마 덮어쓰기 안내·디자인 고정', async ({ page }) => {
  await open(page);
  const ids = (await boxes(page)).map((b) => b.id).sort();
  await page.click('[data-testid=dock-design]');
  await page.click('[data-testid=open-design-studio]');
  for (const id of ['executive', 'financial', 'editorial', 'bento']) {
    await page.click(`[data-testid=layout-preset-${id}]`);
    await expect(page.locator(`[data-testid=layout-preset-${id}]`)).toHaveAttribute('aria-pressed', 'true');
  }
  await page.click('[data-testid=design-close]');
  await page.waitForTimeout(700);
  expect((await boxes(page)).map((b) => b.id).sort()).toEqual(ids);
  await noOverlap(page);
  await page.locator('[data-testid=canvas-sheet]').screenshot({ path: 'artifacts/p5-preset-bento.png' });
  await page.click('[data-testid=undo]');
  await page.waitForTimeout(500);
  await noOverlap(page);

  // 테마: 개별 디자인 덮어쓰기 안내 + 디자인 고정 유지
  await pick(page, 'w-5');
  await page.locator('[data-testid=insp-advanced] > summary').click();
  await page.click('[data-testid=design-chromatic]');
  await pick(page, 'w-6');
  await page.click('[data-testid=design-chromatic]');
  await page.click('[data-testid=insp-style-lock]');
  await page.keyboard.press('Escape');
  await page.click('[data-testid=dock-design]');
  await page.click('[data-testid=open-design-studio]');
  await page.click('[data-testid=design-tab-theme]');
  await page.check('[data-testid=theme-overwrite]');
  await expect(page.locator('[data-testid=design-studio]')).toContainText('위젯 1개의 개별 디자인을 덮어씁니다 · 디자인 고정 1개는 유지');
  await page.click('[data-testid=theme-monochrome]');
  await page.click('[data-testid=design-close]');
  await pick(page, 'w-6');
  await expect(page.locator('[data-testid=design-chromatic]')).toHaveAttribute('aria-pressed', 'true');
  await pick(page, 'w-5');
  await expect(page.locator('[data-testid=design-chromatic]')).not.toHaveAttribute('aria-pressed', 'true');

  // 고정 위젯이 있으면 틀을 적용하지 않고 안내
  await pick(page, 'w-1');
  await page.click('[data-testid=ctx-pin]');
  await page.keyboard.press('Escape');
  await page.click('[data-testid=dock-design]');
  await page.click('[data-testid=open-design-studio]');
  await expect(page.locator('[data-testid=layout-preset-executive]')).toBeDisabled();
  await expect(page.locator('[data-testid=design-studio]')).toContainText('고정한 위젯 1개');
});

test('Workspace: 상세 값, 체크리스트·메모 조작, 데이터 갱신, 편집 복귀', async ({ page }) => {
  await open(page);
  await page.click('[data-testid=new-menu]');
  await page.click('[data-testid=template-personal]');
  await expect(canvasWidgets(page)).toHaveCount(6);
  await page.click('[data-testid=enter-workspace]');
  await expect(page.locator('[data-testid=workspace-mode]')).toBeVisible();
  // 편집 도구 없음
  await expect(page.locator('[data-testid=workspace-mode] [data-testid=dock-add]')).toHaveCount(0);
  const check = page.locator('[data-testid=workspace-sheet] [data-widget-type=checklist]');
  const before = await check.innerText();
  await check.click();
  await expect(page.locator('[data-testid=workspace-detail]')).toBeVisible();
  await page.click('[data-testid=ws-check-0]');
  await expect.poll(() => check.innerText()).not.toBe(before);
  await page.screenshot({ path: 'artifacts/p5-workspace-checklist.png' });
  await page.click('[data-testid=ws-detail-close]');
  await page.locator('[data-testid=workspace-sheet] [data-widget-type=text]').first().click();
  await page.fill('[data-testid=ws-memo]', '오늘은 보고서 마감');
  await expect(page.locator('[data-testid=workspace-sheet] [data-widget-type=text]').first()).toContainText('오늘은 보고서 마감');
  await page.click('[data-testid=ws-detail-close]');
  await page.click('[data-testid=workspace-refresh]');
  await expect(page.locator('[data-testid=data-studio]')).toBeVisible();
  await page.click('[data-testid=close-data-studio]');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-testid=workspace-mode]')).toHaveCount(0);
  // 편집 화면에도 같은 상태
  await expect(page.locator('[data-testid=canvas-sheet] [data-widget-type=text]').first()).toContainText('오늘은 보고서 마감');
});

test('Workspace: 그래프 상세 값이 화면과 일치 (도넛 합계 100%)', async ({ page }) => {
  await open(page);
  await page.click('[data-testid=enter-workspace]');
  await page.locator('[data-testid=workspace-sheet] [data-widget-id=w-6]').click();
  const t = page.locator('[data-testid=ws-detail-table]');
  await expect(t).toContainText('합계');
  await expect(t).toContainText('100%');
  await expect(t).toContainText('44.6%');
  await expect(page.locator('[data-testid=workspace-sheet] [data-widget-id=w-6]')).toContainText('44.6%');
  await page.screenshot({ path: 'artifacts/p5-workspace.png' });
});

test('Export Studio: 1920×1080·3840×2160 PNG, JPG, A4 가로·세로 PDF, 보고서 정보, 쪽 나누기(승인 시)', async ({ page }) => {
  await open(page);
  await page.click('[data-testid=report-summary]');
  await page.fill('[data-testid=report-company]', '주식회사 대시');
  await page.fill('[data-testid=report-asOf]', '2026.11.30');
  await page.fill('[data-testid=report-source]', 'ERP 월마감');
  await page.selectOption('[data-testid=report-confidential]', '대외비');
  await page.check('[data-testid=report-pages]');
  await expect(page.locator('[data-testid=canvas-sheet]')).toContainText('주식회사 대시');
  await expect(page.locator('[data-testid=canvas-sheet]')).toContainText('데이터 기준일 2026.11.30');
  await expect(page.locator('[data-testid=canvas-sheet]')).toContainText('1 / 1');

  await page.click('[data-testid=enter-capture]');
  await page.click('[data-testid="ratio-16:9"]');
  let p = await download(page, '[data-testid=capture-download]', 'png');
  let png = PNG.sync.read(fs.readFileSync(p));
  expect([png.width, png.height]).toEqual([1920, 1080]);
  await page.click('[data-testid=res-4k]');
  await expect(page.locator('[data-testid=capture-spec]')).toContainText('3840 × 2160');
  p = await download(page, '[data-testid=capture-download]', 'png');
  png = PNG.sync.read(fs.readFileSync(p));
  expect([png.width, png.height]).toEqual([3840, 2160]);
  fs.copyFileSync(p, 'artifacts/p5-export-4k.png');
  await page.click('[data-testid=res-base]');
  await page.click('[data-testid=fmt-jpeg]');
  p = await download(page, '[data-testid=capture-download]', 'jpg');
  expect(jpegSize(fs.readFileSync(p))).toEqual({ width: 1920, height: 1080 });

  await page.click('[data-testid=fmt-pdf]');
  await page.click('[data-testid=ratio-a4-landscape]');
  await page.click('[data-testid=res-print]');
  p = await download(page, '[data-testid=capture-download]', 'pdf');
  let info = pdfInfo(p);
  expect(info.head).toBe('%PDF-1.4');
  expect(info.eof).toBe(true);
  expect(info.pages).toBe(1);
  expect(info.boxes[0]).toEqual([841.89, 595.28]);
  expect(info.imgs[0]).toEqual([3508, 2481]);
  fs.copyFileSync(p, 'artifacts/p5-a4-landscape.pdf');
  await page.click('[data-testid=ratio-a4-portrait]');
  p = await download(page, '[data-testid=capture-download]', 'pdf');
  info = pdfInfo(p);
  expect(info.boxes[0]).toEqual([595.28, 841.89]);
  fs.copyFileSync(p, 'artifacts/p5-a4-portrait.pdf');

  // 작은 정사각형: 들어가지 않으면 잘라내지 않고 쪽 나누기를 제안 → 승인해야 적용
  await page.click('[data-testid=ratio-custom]');
  await page.fill('[data-testid=custom-width]', '900');
  await page.press('[data-testid=custom-width]', 'Enter');
  await page.fill('[data-testid=custom-height]', '900');
  await page.press('[data-testid=custom-height]', 'Enter');
  await expect(page.locator('[data-testid=capture-overflow]')).toBeVisible();
  await expect(page.locator('[data-testid=capture-download]')).toBeDisabled();
  await page.click('[data-testid=capture-split]');
  await expect(page.locator('[data-testid=capture-spec]')).toContainText('쪽');
  await expect(page.locator('[data-testid=capture-sheet]')).toContainText('1 / ');
  await page.click('[data-testid=res-base]');
  p = await download(page, '[data-testid=capture-download]', 'pdf');
  info = pdfInfo(p);
  expect(info.pages).toBeGreaterThan(1);
  await page.screenshot({ path: 'artifacts/p5-capture-split.png' });
});
