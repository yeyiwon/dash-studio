import { expect, test, type Page } from '@playwright/test';

const widgets = (page: Page) => page.locator('[data-testid=canvas-sheet] [data-widget-id]');
const w = (page: Page, id: string) => page.locator(`[data-testid=canvas-sheet] [data-widget-id="${id}"]`);
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(widgets(page).first()).toBeVisible();
}
const rel = async (page: Page, id: string) => {
  const s = (await page.locator('[data-testid=canvas-sheet]').boundingBox())!;
  const b = (await w(page, id).boundingBox())!;
  return { top: (b.y - s.y) / s.height, bottom: (b.y + b.height - s.y) / s.height, left: (b.x - s.x) / s.width };
};

test('smart placement: preview before adding, intent top / bottom, undo', async ({ page }) => {
  await open(page, '/app?template=finance');
  const n = await widgets(page).count();
  await page.click('[data-testid=dock-add]');
  await page.click('[data-testid=intent-top]');
  await page.hover('[data-testid=dock-add-kpi]');
  await expect(page.getByTestId('place-ghost')).toBeVisible();
  await page.click('[data-testid=dock-add-kpi]');
  await expect(widgets(page)).toHaveCount(n + 1);
  const id = `w-${n + 1}`;
  expect((await rel(page, id)).top).toBeLessThan(0.35);
  await page.click('[data-testid=dock-add]');
  await page.click('[data-testid=intent-bottom]');
  await page.click('[data-testid=dock-add-table]');
  await expect(widgets(page)).toHaveCount(n + 2);
  expect((await rel(page, `w-${n + 2}`)).bottom).toBeGreaterThan(0.85);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await expect(widgets(page)).toHaveCount(n + 1);
});

test('add next to a widget from the context menu', async ({ page }) => {
  await open(page, '/app?template=finance');
  await w(page, 'w-5').click({ button: 'right' });
  await page.click('[data-testid=cm-add-near]');
  await expect(page.getByTestId('dock-add-menu')).toBeVisible();
  await expect(page.getByTestId('intent-near')).toHaveAttribute('aria-checked', 'true');
  await page.click('[data-testid=dock-add-text]');
  const a = (await w(page, 'w-8').boundingBox())!;
  const b = (await w(page, 'w-5').boundingBox())!;
  const gap = Math.min(Math.abs(a.x - (b.x + b.width)), Math.abs(b.x - (a.x + a.width)), Math.abs(a.y - (b.y + b.height)), Math.abs(b.y - (a.y + a.height)));
  expect(gap).toBeLessThan(30);
});

test('layout recommendations: six real previews, apply and undo', async ({ page }) => {
  await open(page, '/app?template=analytics');
  const before = await w(page, 'w-1').boundingBox();
  await page.click('[data-testid=open-design]');
  await expect(page.locator('[data-testid^=recommend-]')).toHaveCount(6);
  await page.click('[data-testid=recommend-metrics]');
  await expect(page.getByTestId('recommend-metrics')).toHaveAttribute('aria-pressed', 'true');
  await page.click('[data-testid=design-close]');
  await page.keyboard.press('Control+z');
  await expect.poll(async () => JSON.stringify(await w(page, 'w-1').boundingBox())).toBe(JSON.stringify(before));
});

test('visual intelligence: data-based chart advice keeps the data link', async ({ page }) => {
  await open(page, '/app?template=finance');
  await w(page, 'w-6').click();
  await page.selectOption('[data-testid=bind-source]', '__new');
  await expect(page.getByTestId('visual-advice')).toBeVisible();
  const first = page.locator('[data-testid=visual-advice] button:not([disabled])').first();
  const label = (await first.locator('strong').innerText()).trim();
  await first.click();
  await expect(page.getByTestId('binding-panel')).toHaveAttribute('data-bound', 'true');
  await expect(page.locator('[data-testid=visual-advice] button[aria-pressed=true] strong')).toHaveText(label);
});

test('design check: finds mixed units, fixes only on request, undoable', async ({ page }) => {
  await open(page, '/app?template=finance');
  await w(page, 'w-1').click();
  const cur = await page.locator('[data-testid=insp-unit]').inputValue();
  await page.selectOption('[data-testid=insp-unit]', cur === 'million' ? 'hundredMillion' : 'million');
  await page.click('[data-testid=open-check]');
  await expect(page.getByTestId('issue-units')).toBeVisible();
  // 열어 두기만 해서는 아무것도 바뀌지 않는다
  await expect(page.locator('[data-testid=insp-unit]')).not.toHaveValue(cur);
  await page.click('[data-testid=issue-fix-units]');
  await expect(page.getByTestId('issue-units')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('issue-units')).toBeVisible();
});
