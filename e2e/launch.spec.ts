import { expect, test } from '@playwright/test';

const canvasWidgets = (page: import('@playwright/test').Page) => page.locator('[data-testid=canvas-sheet] [data-widget-id]');

test('landing: live hero adds/removes real widgets and relayouts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' }); // 자동 재생을 끄고 직접 조작만 검사
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('위젯을 골라 만드는 대시보드');
  const stage = page.locator('.ld-stage [data-dashboard-root] [data-widget-id]');
  await expect(stage).toHaveCount(2);
  await page.click('[data-testid=hero-chip-todo]');
  await expect(stage).toHaveCount(3);
  await expect(page.getByTestId('hero-status')).toContainText('위젯 3개');
  await page.click('[data-testid=hero-chip-rev]');
  await expect(stage).toHaveCount(2);
  // 무료 이용 범위만 보이고, 살 수 없는 가격은 보이지 않는다
  await expect(page.getByTestId('free-scope')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('9,900원');
  expect(errors).toEqual([]);
});

test('landing → editor without signup, template creates a new project', async ({ page }) => {
  await page.goto('/templates');
  await page.click('[data-testid=tpl-project]');
  await expect(page).toHaveURL(/\/app#\/p\//);
  await expect(canvasWidgets(page)).toHaveCount(6);
  await expect(page.locator('[data-testid=overflow-banner]')).toHaveCount(0);
});

test('collection link opens editor with that widget design', async ({ page }) => {
  await page.goto('/collections');
  await page.click('[data-testid=add-modern-waterfall]');
  await expect(page).toHaveURL(/\/app#\/p\//);
  await expect(canvasWidgets(page)).toHaveCount(1);
  const w = canvasWidgets(page).first();
  await expect(w).toHaveAttribute('data-widget-id', /.+/);
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved');
  const proj = await page.evaluate(async () => {
    const r = indexedDB.open('dash-studio');
    const db: IDBDatabase = await new Promise((res) => (r.onsuccess = () => res(r.result)));
    const all: { project: { widgets: { type: string; variant: string }[]; dashboard: { style: { collection: string } } } }[] = await new Promise((res) => {
      const q = db.transaction('projects').objectStore('projects').getAll();
      q.onsuccess = () => res(q.result);
    });
    return all.map((x) => ({ c: x.project.dashboard.style.collection, w: x.project.widgets.map((y) => `${y.type}:${y.variant}`) }));
  });
  expect(proj.some((p) => p.c === 'modern' && p.w.join() === 'waterfall:classic')).toBe(true);
});

test('empty canvas quick add + onboarding checklist ticks itself', async ({ page }) => {
  await page.goto('/app?template=blank');
  await expect(page.getByTestId('empty-canvas')).toBeVisible();
  const ob = page.getByTestId('onboarding');
  await expect(ob).toBeVisible();
  await page.click('[data-testid=quick-add-kpi]');
  await expect(page.getByTestId('empty-canvas')).toHaveCount(0);
  await page.click('[data-testid=add-bar]');
  await page.click('[data-testid=add-area]');
  await expect(canvasWidgets(page)).toHaveCount(3);
  await expect(page.getByTestId('onboarding-toggle')).toContainText('2/5');
  await page.click('[data-testid=onboarding-toggle]');
  await expect(ob.locator('[data-step=add]')).toHaveAttribute('data-done', 'true');
  await expect(ob.locator('[data-step=layout]')).toHaveAttribute('data-done', 'true');
  await page.click('[data-testid=onboarding-hide]');
  await expect(ob).toHaveCount(0);
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved');
  await page.reload();
  await expect(canvasWidgets(page)).toHaveCount(3);
  await expect(page.getByTestId('onboarding')).toHaveCount(0);
});

test('entitlements come from the server; security headers set', async ({ request }) => {
  const r = await request.get('/api/entitlements');
  expect(r.ok()).toBe(true);
  const e = await r.json();
  expect(e.source).toBe('server');
  expect(e.plan).toBe('beta');
  const h = (await request.get('/app')).headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).toContain("connect-src 'self'");
  expect(h['x-content-type-options']).toBe('nosniff');
});

test('import rejects oversize tables with a clear message', async ({ page }) => {
  await page.goto('/app');
  await expect(canvasWidgets(page).first()).toBeVisible();
  await page.click('[data-testid=open-data-studio]');
  const big = 'a,b\n' + Array.from({ length: 50_010 }, (_, i) => `${i},${i}`).join('\n');
  await page.locator('[data-testid=file-input]').setInputFiles({ name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.from(big) });
  await expect(page.getByText(/행이 .* 너무 많습니다/)).toBeVisible();
  await page.locator('[data-testid=file-input]').setInputFiles({ name: 'x.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') });
  await expect(page.getByText(/CSV·TSV·TXT·XLSX 파일만/)).toBeVisible();
});

for (const vp of [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
]) {
  test(`landing has no horizontal overflow on ${vp.name}`, async ({ page }) => {
    await page.setViewportSize(vp);
    for (const path of ['/', '/templates', '/collections', '/pricing', '/privacy', '/terms']) {
      await page.goto(path);
      await page.waitForTimeout(300);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, path).toBeLessThanOrEqual(0);
    }
  });
}

test('keyboard: skip link and primary CTA reachable', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.locator('.ld-skip')).toBeFocused();
  for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
  const tag = await page.evaluate(() => document.activeElement?.textContent ?? '');
  expect(tag.length).toBeGreaterThan(0);
});

test('an edit made just before refresh is not lost', async ({ page }) => {
  await page.goto('/app?template=blank');
  await expect(page.getByTestId('empty-canvas')).toBeVisible();
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved');
  await page.click('[data-testid=quick-add-kpi]');
  await page.reload(); // 자동 저장(0.45초) 전에 새로 고침
  await expect(canvasWidgets(page)).toHaveCount(1);
});

test('old editor links on / are forwarded to /app', async ({ page }) => {
  await page.goto('/?template=sales');
  await expect(page).toHaveURL(/\/app#\/p\//);
  await expect(canvasWidgets(page)).toHaveCount(7);
  await page.goto('/#/studio');
  await expect(page).toHaveURL(/\/app#\/studio/);
  await expect(page.getByTestId('my-studio')).toBeVisible();
});

test('public experience: showcase opens editor, playground switches graph and design, share meta present', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  // 공유 미리보기·검색 메타데이터
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /opengraph-image/);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  await expect(page.locator('link[rel=canonical]')).toHaveCount(1);
  // 놀이터: 그래프 모양과 디자인을 바꿔도 위젯 수는 그대로
  const stage = page.locator('.ld-stage [data-dashboard-root] [data-widget-id]');
  await expect(stage).toHaveCount(2);
  await page.click('[data-testid=hero-graph]');
  await expect(page.getByTestId('hero-status')).toContainText('그래프로 바꿨습니다');
  await page.click('[data-testid=hero-look]');
  await expect(page.getByTestId('hero-look')).toContainText('Corporate');
  await expect(stage).toHaveCount(2);
  // FAQ와 피드백 경로
  await expect(page.getByTestId('faq')).toContainText('GitHub 이슈');
  // 활용 사례 → 편집기
  await page.click('[data-testid=tpl-game-log]');
  await expect(page).toHaveURL(/\/app#\/p\//);
  await expect(canvasWidgets(page)).toHaveCount(5);
  await expect(page.locator('[data-testid=overflow-banner]')).toHaveCount(0);
  expect(errors).toEqual([]);
  for (const path of ['/robots.txt', '/sitemap.xml', '/opengraph-image.png', '/apple-icon.png', '/icon.svg', '/screens/editor.jpg']) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
});

test('every showcase template fits without overflow', async ({ page }) => {
  for (const id of ['spending', 'life-year', 'game-log', 'creator', 'habits']) {
    await page.goto(`/app?template=${id}`);
    await expect(canvasWidgets(page)).toHaveCount(5);
    await expect(page.locator('[data-testid=overflow-banner]')).toHaveCount(0);
  }
});
