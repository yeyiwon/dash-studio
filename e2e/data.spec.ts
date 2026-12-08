import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { PNG } from 'pngjs';

const canvasWidgets = (page: Page) => page.locator('[data-testid=canvas-sheet] [data-widget-id]');
const w = (page: Page, id: string) => page.locator(`[data-testid=canvas-sheet] [data-widget-id=${id}]`);
const CSV = 'e2e/fixtures/sample-sales.csv';
const XLSX = 'e2e/fixtures/sample-sales.xlsx';

async function open(page: Page) {
  await page.goto('/app');
  await expect(canvasWidgets(page)).toHaveCount(7);
  await page.evaluate(() => document.fonts.ready);
}
async function pick(page: Page, id: string) {
  await page.keyboard.press('Escape');
  await w(page, id).click();
}
async function rects(page: Page) {
  return page.$$eval('[data-testid=canvas-sheet] [data-widget-id]', (els) =>
    els.map((e) => [e.getAttribute('data-widget-id'), (e as HTMLElement).style.left, (e as HTMLElement).style.top, (e as HTMLElement).style.width, (e as HTMLElement).style.height].join('|')).sort(),
  );
}
async function importFile(page: Page, file: string) {
  await page.click('[data-testid=open-data-studio]');
  await page.setInputFiles('[data-testid=file-input]', file);
  await expect(page.locator('[data-testid=import-panel]')).toBeVisible();
}
/** 위젯을 소스에 연결: 항목=월, 값=col, 지역 필터 */
async function bind(page: Page, id: string, y: string, region = '서울') {
  await pick(page, id);
  await page.selectOption('[data-testid=bind-source]', { label: await page.locator('[data-testid=bind-source] option').nth(1).innerText() });
  await page.selectOption('[data-testid=bind-x]', { label: '월' });
  if (await page.locator('[data-testid=bind-y]').count()) await page.selectOption('[data-testid=bind-y]', { label: y });
  await page.selectOption('[data-testid=bind-filter-col]', { label: '지역' });
  await page.fill('[data-testid=bind-filter-value]', region);
}
const saved = (page: Page) => expect(page.locator('[data-testid=save-status]')).toHaveAttribute('data-state', 'saved', { timeout: 5000 });

test('CSV 가져오기 → KPI·막대·추이가 한 데이터에 연결되고, 한 번 고치면 함께 바뀐다 (배치·디자인 유지)', async ({ page }) => {
  await open(page);
  const before = await rects(page);
  const variants = await page.$$eval('[data-testid=canvas-sheet] [data-widget-id]', (els) => els.map((e) => e.getAttribute('data-widget-type')));

  await importFile(page, CSV);
  // 미리보기: 머리글·유형 자동 인식
  await expect(page.locator('[data-testid=import-type-0]')).toHaveValue('date');
  await expect(page.locator('[data-testid=import-type-2]')).toHaveValue('currency');
  await expect(page.locator('[data-testid=import-type-4]')).toHaveValue('number');
  await expect(page.locator('[data-testid=import-type-5]')).toHaveValue('percent');
  await page.click('[data-testid=import-confirm]');
  await expect(page.locator('[data-testid=data-grid] tbody tr')).toHaveCount(24);
  await page.click('[data-testid=close-data-studio]');

  await bind(page, 'w-1', '매출');
  await bind(page, 'w-7', '매출');
  await bind(page, 'w-5', '매출');
  await page.keyboard.press('Escape');
  // 2026-12 서울 매출 = 42,000,000 + 11×3,100,000 + 2×1,800,000 = 79,700,000
  await expect(w(page, 'w-1')).toContainText(/0\.8억|7,970만|0\.80억/);
  const kpiBefore = await w(page, 'w-1').innerText();
  const barBefore = await w(page, 'w-7').innerText();
  expect(await rects(page)).toEqual(before);

  // 데이터 한 칸 수정 → 연결된 세 위젯이 함께 바뀐다
  await page.click('[data-testid=open-data-studio]');
  const last = page.locator('[data-cell="22:2"]'); // 23번째 행 = 2026-12 서울
  await last.fill('200000000');
  await last.press('Enter');
  await page.click('[data-testid=close-data-studio]');
  await expect(w(page, 'w-1')).toContainText(/2(\.0+)?억/);
  await expect.poll(() => w(page, 'w-7').innerText()).not.toBe(barBefore);
  // 배치·유형·크기 그대로
  expect(await rects(page)).toEqual(before);
  expect(await page.$$eval('[data-testid=canvas-sheet] [data-widget-id]', (els) => els.map((e) => e.getAttribute('data-widget-type')))).toEqual(variants);

  // 실행 취소 한 번 → 셋 다 원래 값
  await page.click('[data-testid=undo]');
  await expect.poll(() => w(page, 'w-1').innerText()).toBe(kpiBefore);

  // 캡처·PNG도 같은 데이터
  await page.click('[data-testid=enter-capture]');
  await expect.poll(() => page.locator('[data-testid=capture-sheet] [data-widget-id=w-1]').innerText()).toBe(kpiBefore);
  await page.keyboard.press('Escape');
  await page.locator('[data-testid=canvas-sheet]').screenshot({ path: 'artifacts/p4-bound-dashboard.png' });
});

test('Excel(.xlsx) 가져오기: 시트·날짜·숫자 해석, 열 선택, 붙여넣기, 잘못된 값 안내', async ({ page }) => {
  await open(page);
  await importFile(page, XLSX);
  await expect(page.locator('[data-testid=import-panel]')).toContainText('24행');
  await expect(page.locator('[data-testid=import-type-0]')).toHaveValue('date');
  await expect(page.locator('[data-testid=import-type-2]')).toHaveValue('currency');
  // 열 선택: 주문수 제외, 전환율은 퍼센트로
  await page.uncheck('[data-testid=import-col-4]');
  await page.selectOption('[data-testid=import-type-5]', 'percent');
  await page.click('[data-testid=import-confirm]');
  await expect(page.locator('[data-testid=data-grid] thead th')).toHaveCount(5 + 2);
  await expect(page.locator('[data-cell="0:0"]')).toHaveValue('2026-01-01');
  await expect(page.locator('[data-cell="0:4"]')).toHaveValue('2.1%');
  await page.screenshot({ path: 'artifacts/p4-data-studio.png' });

  // 잘못된 값: 안내 + 칸 표시, 계산에서 제외
  const c = page.locator('[data-cell="1:2"]');
  await c.fill('모름');
  await c.press('Enter');
  await expect(page.locator('[data-testid=source-issues]')).toContainText('해석하지 못한 값 1개');
  await expect(page.locator('td[data-issue=invalid]')).toHaveCount(1);

  // 붙여넣기로 새 데이터
  await page.click('[data-testid=import-paste]');
  await page.fill('[data-testid=paste-text]', '분기\t방문\n1분기\t1200\n2분기\t\n3분기\t1800');
  await page.click('[data-testid=paste-next]');
  await expect(page.locator('[data-testid=import-summary]')).toContainText('빈 값 1개');
  await page.click('[data-testid=import-confirm]');
  await expect(page.locator('[data-testid=source-item]')).toHaveCount(2);
  await expect(page.locator('[data-testid=source-issues]')).toContainText('빈 값 1개');
});

test('저장·새로고침 복원 · 복제 후 데이터 교체해도 원본 불변 · 백업/복원 · 사용자 템플릿', async ({ page }) => {
  await open(page);
  await importFile(page, CSV);
  await page.click('[data-testid=import-confirm]');
  await page.click('[data-testid=close-data-studio]');
  await bind(page, 'w-1', '매출');
  await bind(page, 'w-7', '매출');
  await page.click('[data-testid=size-wide]');
  await page.fill('[data-testid=project-name]', '스토어 실적');
  await page.keyboard.press('Escape');
  await saved(page);
  const layout = await rects(page);
  const kpi = await w(page, 'w-1').innerText();

  // 새로고침 → 전부 복원 (데이터·연결·배치·이름)
  await page.reload();
  await expect(canvasWidgets(page)).toHaveCount(7);
  await expect(page.locator('[data-testid=project-name]')).toHaveValue('스토어 실적');
  expect(await rects(page)).toEqual(layout);
  await expect.poll(() => w(page, 'w-1').innerText()).toBe(kpi);
  await pick(page, 'w-1');
  await expect(page.locator('[data-testid=binding-panel]')).toHaveAttribute('data-bound', 'true');

  // 복제해서 열기 → 복제본 데이터 교체 → 원본 그대로
  await page.click('[data-testid=project-menu]');
  await page.click('[data-testid=menu-duplicate]');
  await expect(page.locator('[data-testid=project-name]')).toHaveValue('스토어 실적 사본');
  await page.click('[data-testid=open-data-studio]');
  await page.click('[data-testid=replace-paste]');
  await page.fill('[data-testid=paste-text]', '월,지역,매출\n2026-01,서울,5000000\n2026-02,서울,9000000');
  await page.click('[data-testid=paste-next]');
  await page.click('[data-testid=import-confirm]');
  await page.click('[data-testid=close-data-studio]');
  await expect.poll(() => w(page, 'w-1').innerText()).not.toBe(kpi);
  expect(await rects(page)).toEqual(layout); // 데이터를 바꿔도 배치 유지
  await saved(page);

  await page.click('[data-testid=go-studio]');
  await expect(page.locator('[data-testid=project-card]')).toHaveCount(2);
  await page.screenshot({ path: 'artifacts/p4-my-studio.png' });
  await page.locator('[data-testid=project-card]').filter({ has: page.locator('input[value="스토어 실적"]') }).locator('[data-testid=open-project]').click();
  await expect.poll(() => w(page, 'w-1').innerText()).toBe(kpi);

  // JSON 백업 → 복원은 새 프로젝트로 (덮어쓰지 않음)
  await page.click('[data-testid=project-menu]');
  const dl = page.waitForEvent('download');
  await page.click('[data-testid=menu-backup]');
  const path = `artifacts/backup-${Date.now()}.json`;
  await (await dl).saveAs(path);
  const json = JSON.parse(fs.readFileSync(path, 'utf8'));
  expect(json.format).toBe('dash-studio-backup');
  expect(json.projects[0].dataSources[0].rows).toHaveLength(24);
  await page.click('[data-testid=go-studio]');
  await page.setInputFiles('[data-testid=restore-input]', path);
  await expect(page.locator('[data-testid=studio-flash]')).toContainText('복원 완료');
  await expect(page.locator('[data-testid=project-card]')).toHaveCount(3);
  // 잘못된 파일은 이유와 함께 거부
  await page.setInputFiles('[data-testid=restore-input]', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.locator('[data-testid=studio-error]')).toContainText('버전');
  await expect(page.locator('[data-testid=project-card]')).toHaveCount(3);

  // 사용자 템플릿 → 새 프로젝트, 원본 불변
  await page.locator('[data-testid=project-card]').first().getByRole('button', { name: '템플릿으로' }).click();
  await expect(page.locator('[data-testid=user-template]')).toHaveCount(1);
  await page.click('[data-testid=use-template]');
  await expect(canvasWidgets(page)).toHaveCount(7);
  await page.click('[data-testid=go-studio]');
  await expect(page.locator('[data-testid=project-card]')).toHaveCount(4);

  // 이름 변경 · 삭제
  const card = page.locator('[data-testid=project-card]').first();
  await card.locator('[data-testid=project-card-name]').fill('이름 바꾼 프로젝트');
  await card.locator('[data-testid=project-card-name]').press('Enter');
  await expect(page.locator('input[value="이름 바꾼 프로젝트"]')).toHaveCount(1);
  await page.locator('[data-testid=project-card]').last().locator('[data-testid=delete-project]').click();
  await page.click('[data-testid=confirm-delete]');
  await expect(page.locator('[data-testid=project-card]')).toHaveCount(3);

  // 브라우저를 닫았다 연 것처럼 새 탭에서도 그대로
  const p2 = await page.context().newPage();
  await p2.goto('/app#/studio');
  await expect(p2.locator('[data-testid=project-card]')).toHaveCount(3);
});

test('연결된 위젯: 항목이 많으면 안내하고, 연결을 끊어도 값은 남는다', async ({ page }) => {
  await open(page);
  await importFile(page, CSV);
  await page.click('[data-testid=import-confirm]');
  await page.click('[data-testid=close-data-studio]');
  // 이 검사는 위젯 너비에 따라 달라지므로 예전 기본 스타일(간격 24)로 고정한다
  await page.keyboard.press('Escape');
  await page.click('[data-testid=preset-pearl]');
  await pick(page, 'w-7');
  await page.selectOption('[data-testid=bind-source]', { index: 1 });
  await page.selectOption('[data-testid=bind-x]', { label: '월' });
  await page.selectOption('[data-testid=bind-agg]', 'avg');
  await page.click('[data-testid=size-small]');
  await expect(page.locator('[data-testid=bind-crowd]')).toBeVisible();
  await page.click('[data-testid=bind-crowd-limit]');
  await expect(page.locator('[data-testid=bind-crowd]')).toHaveCount(0);
  const text = await w(page, 'w-7').innerText();
  await page.click('[data-testid=bind-unlink]');
  await expect.poll(() => w(page, 'w-7').innerText()).toBe(text);
  await expect(page.locator('[data-testid=binding-panel]')).not.toHaveAttribute('data-bound', 'true');
  // PNG에 편집 UI 없이 같은 값
  const dl = page.waitForEvent('download', { timeout: 30_000 });
  await page.click('[data-testid=export-png]');
  const p = `artifacts/p4-${Date.now()}.png`;
  await (await dl).saveAs(p);
  const png = PNG.sync.read(fs.readFileSync(p));
  expect([png.width, png.height]).toEqual([1920, 1080]);
});

test('저장 실패는 숨기지 않고 표시한다', async ({ page }) => {
  await open(page);
  await saved(page);
  // 저장소가 가득 찬 상황을 흉내
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = function () {
      throw new DOMException('quota exceeded', 'QuotaExceededError');
    };
  });
  await page.fill('[data-testid=project-name]', '저장 안 되는 이름');
  await expect(page.locator('[data-testid=save-status]')).toHaveAttribute('data-state', 'error', { timeout: 5000 });
  await expect(page.locator('[data-testid=save-status]')).toContainText('저장 공간이 부족');
});
