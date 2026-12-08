// 실제 업무 시나리오 A·B·C — 처음부터 출력까지 실행하고 소요 시간·사용자 조작 수를 기록한다.
// 시간은 자동화 실행 시간(사람의 읽기·판단 시간 제외)이고, 조작 수는 사람이 해야 하는 클릭·입력·파일 선택 수다.
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import JSZip from 'jszip';
import { PNG } from 'pngjs';

const W = (page: Page) => page.locator('[data-testid=canvas-sheet] [data-widget-id]');
const results: Record<string, unknown>[] = [];

function recorder(page: Page) {
  let actions = 0;
  const t0 = Date.now();
  return {
    click: async (sel: string) => (actions++, page.click(sel)),
    fill: async (sel: string, v: string) => (actions++, page.fill(sel, v)),
    select: async (sel: string, v: string) => (actions++, page.selectOption(sel, v)),
    file: async (trigger: string, name: string, body: string | Buffer) => {
      actions += 2; // 버튼 클릭 + 파일 선택
      const fc = page.waitForEvent('filechooser');
      await page.click(trigger);
      await (await fc).setFiles({ name, mimeType: name.endsWith('.csv') ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: typeof body === 'string' ? Buffer.from(body) : body });
    },
    download: async (name: string) => {
      actions++;
      const dl = page.waitForEvent('download', { timeout: 90_000 });
      await page.click('[data-testid=capture-download]');
      const p = `artifacts/scn-${name}-${Date.now()}.${(await dl).suggestedFilename().split('.').pop()}`;
      await (await dl).saveAs(p);
      return p;
    },
    done: (id: string, extra: Record<string, unknown> = {}) => results.push({ id, seconds: +((Date.now() - t0) / 1000).toFixed(1), actions, ...extra }),
  };
}

const monthly = (rows: [string, number, number, number][]) => ['월,매출,목표,비용', ...rows.map((r) => r.join(','))].join('\n');
const NOV: [string, number, number, number][] = [['2026-06', 1180000000, 1200000000, 820000000], ['2026-07', 1240000000, 1220000000, 850000000], ['2026-08', 1210000000, 1250000000, 840000000], ['2026-09', 1290000000, 1270000000, 870000000], ['2026-10', 1330000000, 1300000000, 880000000], ['2026-11', 1380000000, 1350000000, 900000000]];
const DEC: [string, number, number, number][] = [...NOV.slice(1), ['2026-12', 1460000000, 1400000000, 930000000]];

test.describe.configure({ mode: 'serial' });

test('A. 월간 재무 보고서: 엑셀 가져오기 → KPI·그래프 → 자동 배치 → 디자인 → PPTX', async ({ page }) => {
  await page.goto('/app?template=blank');
  await expect(page.getByTestId('empty-canvas')).toBeVisible();
  const r = recorder(page);
  await r.click('[data-testid=open-data-studio]');
  await r.file('[data-testid=import-file]', 'sales.xlsx', fs.readFileSync('e2e/fixtures/sample-sales.xlsx'));
  await r.click('[data-testid=import-confirm]');
  await r.click('[data-testid=suggest-widgets]');
  const n = Number((await page.getByTestId('suggest-add').innerText()).replace(/\D/g, ''));
  await r.click('[data-testid=suggest-add]');
  await expect(W(page)).toHaveCount(n);
  await r.click('[data-testid=auto-arrange]');
  await r.click('[data-testid=dock-design]');
  await r.click('[data-testid=dock-collection-swiss]');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await r.fill('[data-testid=dash-title]', '12월 월간 재무 보고');
  await r.fill('[data-testid=dash-period]', '2026년 12월');
  await page.screenshot({ path: 'artifacts/scn-A.png' });
  await r.click('[data-testid=enter-capture]');
  await r.click('[data-testid=fmt-pptx]');
  const f = await r.download('A');
  const zip = await JSZip.loadAsync(fs.readFileSync(f));
  expect(zip.file('ppt/slides/slide1.xml')).toBeTruthy();
  r.done('A', { widgets: n });
});

test('B. 영업·마케팅 보고서: 실적 입력 → 목표 대비 → 위치 지정 추가 → PDF', async ({ page }) => {
  await page.goto('/app?template=blank');
  await expect(page.getByTestId('empty-canvas')).toBeVisible();
  const r = recorder(page);
  await r.click('[data-testid=open-data-studio]');
  await r.click('[data-testid=import-paste]');
  await r.fill('[data-testid=paste-text]', '채널\t실적\t목표\n검색광고\t420\t400\nSNS\t310\t350\n제휴\t180\t160\n이메일\t95\t120');
  await r.click('[data-testid=paste-next]');
  await r.click('[data-testid=import-confirm]');
  await r.click('[data-testid=suggest-widgets]');
  const types = await page.locator('[data-testid=widget-suggest] select').evaluateAll((els) => els.map((e) => (e as HTMLSelectElement).value));
  expect(types.some((t) => t === 'variance' || t === 'progress')).toBe(true);
  const n = Number((await page.getByTestId('suggest-add').innerText()).replace(/\D/g, ''));
  await r.click('[data-testid=suggest-add]');
  await expect(W(page)).toHaveCount(n);
  // 해설 위젯을 위에 추가
  await r.click('[data-testid=dock-add]');
  await r.click('[data-testid=zone-top]');
  await r.click('[data-testid=dock-add-insight]');
  await expect(W(page)).toHaveCount(n + 1);
  await page.keyboard.press('Escape');
  await page.screenshot({ path: 'artifacts/scn-B.png' });
  await r.click('[data-testid=enter-capture]');
  await r.click('[data-testid=ratio-a4-landscape]');
  await r.click('[data-testid=fmt-pdf]');
  const f = await r.download('B');
  expect(fs.readFileSync(f).subarray(0, 4).toString()).toBe('%PDF');
  r.done('B', { widgets: n + 1 });
});

test('C. 반복 보고서: 지난달 보고서 복제 → 다음 달 데이터 교체 → 모든 위젯 갱신 · 배치 유지 → PNG', async ({ page }) => {
  // 준비(측정 제외): 11월 보고서
  await page.goto('/app?template=blank');
  await page.click('[data-testid=open-data-studio]');
  const fc = page.waitForEvent('filechooser');
  await page.click('[data-testid=import-file]');
  await (await fc).setFiles({ name: 'finance-nov.csv', mimeType: 'text/csv', buffer: Buffer.from(monthly(NOV)) });
  await page.click('[data-testid=import-confirm]');
  await page.click('[data-testid=suggest-widgets]');
  await page.click('[data-testid=suggest-add]');
  await page.fill('[data-testid=project-name]', '11월 재무 보고');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved', { timeout: 6000 });
  const n = await W(page).count();
  const rects = () => page.$$eval('[data-testid=canvas-sheet] [data-widget-id]', (els) => els.map((e) => [e.getAttribute('data-widget-id'), (e as HTMLElement).style.left, (e as HTMLElement).style.top, (e as HTMLElement).style.width, (e as HTMLElement).style.height].join('|')).sort());
  const before = await rects();
  const textBefore = await page.locator('[data-testid=canvas-sheet]').innerText();

  // 측정 시작
  const r = recorder(page);
  await r.click('[data-testid=go-studio]');
  await expect(page.locator('[data-testid=project-card]')).toHaveCount(1);
  await r.click('[data-testid=duplicate-project]');
  await expect(page.locator('[data-testid=project-card]')).toHaveCount(2);
  await r.click('[data-testid=project-card]:first-child [data-testid=open-project]');
  await expect(W(page)).toHaveCount(n);
  await r.fill('[data-testid=project-name]', '12월 재무 보고');
  await page.keyboard.press('Escape');
  await r.fill('[data-testid=dash-period]', '2026년 12월');
  await r.click('[data-testid=open-data-studio]');
  await r.file('[data-testid=replace-file]', 'finance-dec.csv', monthly(DEC));
  await expect(page.getByTestId('import-updates')).toContainText(`${n}개`);
  await expect(page.getByTestId('import-broken')).toHaveCount(0);
  await r.click('[data-testid=import-confirm]');
  await r.click('[data-testid=close-data-studio]');
  await expect.poll(async () => (await page.locator('[data-testid=canvas-sheet]').innerText()) !== textBefore).toBe(true);
  expect(await rects()).toEqual(before);
  await page.screenshot({ path: 'artifacts/scn-C.png' });
  await r.click('[data-testid=enter-capture]');
  await r.click('[data-testid="ratio-16:9"]');
  await r.click('[data-testid=fmt-png]');
  const f = await r.download('C');
  const png = PNG.sync.read(fs.readFileSync(f));
  expect([png.width, png.height]).toEqual([1920, 1080]);
  r.done('C', { widgets: n });

  // 원본(11월)은 그대로
  await page.click('[data-testid=exit-capture]');
  await page.click('[data-testid=go-studio]');
  await expect(page.locator('input[value="11월 재무 보고"]')).toHaveCount(1);
  await page.locator('[data-testid=project-card]').filter({ has: page.locator('input[value="11월 재무 보고"]') }).locator('[data-testid=open-project]').click();
  await expect(W(page)).toHaveCount(n);
  expect(await page.locator('[data-testid=canvas-sheet]').innerText()).toBe(textBefore);
});

test.afterAll(() => fs.writeFileSync('artifacts/scenarios.json', JSON.stringify(results, null, 1)));
