import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { PNG } from 'pngjs';

const w = (page: Page, id: string) => page.locator(`[data-testid=canvas-sheet] [data-widget-id="${id}"]`);
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('[data-testid=canvas-sheet] [data-widget-id]').first()).toBeVisible();
}

test('dimensional graphics render from data; depth Flat/Soft/Optical changes look, not values', async ({ page }) => {
  await open(page, '/app?template=dimensional-designs');
  await expect(w(page, 'd-ring')).toContainText('72.4');
  await expect(w(page, 'd-res')).toContainText('64.0');
  await expect(w(page, 'd-energy')).toContainText('70.8');
  await expect(w(page, 'd-part').locator('canvas')).toHaveAttribute('data-particles', '38');
  await expect(w(page, 'd-dot')).toHaveAttribute('data-widget-id', 'd-dot');
  await expect(w(page, 'd-dot').getByRole('img')).toHaveAttribute('aria-label', /12\.8억/);
  // 값을 바꾸면 그래픽이 따라 바뀐다
  await w(page, 'd-part').click();
  await page.fill('[data-testid=field-current]', '51');
  await page.keyboard.press('Tab');
  await expect(w(page, 'd-part').locator('canvas')).toHaveAttribute('data-particles', '51');
  // 입체 표현 바꾸기: 숫자는 그대로
  await w(page, 'd-ring').click();
  await expect(page.getByTestId('depth-picker')).toBeVisible();
  const before = await w(page, 'd-ring').locator('svg').first().innerHTML();
  await page.click('[data-testid=depth-flat]');
  await expect(page.getByTestId('depth-flat')).toHaveAttribute('aria-checked', 'true');
  expect(await w(page, 'd-ring').locator('svg').first().innerHTML()).not.toBe(before);
  await expect(w(page, 'd-ring')).toContainText('72.4');
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('depth-optical')).toHaveAttribute('aria-checked', 'true');
});

test('3D objects: real WebGL render, data fill, decor mode, exported into PNG', async ({ page }) => {
  await open(page, '/app?template=objects-3d');
  const canv = page.locator('[data-testid=canvas-sheet] canvas[data-object3d]');
  await expect(canv).toHaveCount(6);
  await expect.poll(async () => page.evaluate(() => [...document.querySelectorAll('[data-testid=canvas-sheet] canvas[data-object3d]')].every((c) => (c as HTMLCanvasElement).dataset.rendered === '1')), { timeout: 30000 }).toBe(true);
  const alpha = (id: string, fy: number) =>
    page.evaluate(
      ([id, fy]) => {
        const c = document.querySelector(`[data-testid=canvas-sheet] [data-widget-id=${id}] canvas`) as HTMLCanvasElement;
        return c.getContext('2d')!.getImageData(Math.round(c.width / 2), Math.round(c.height * (fy as number)), 1, 1).data[3];
      },
      [id, fy],
    );
  expect(await alpha('o-cap', 0.6)).toBeGreaterThan(200);
  await expect(page.locator('[data-widget-id=o-sph] canvas')).toHaveAttribute('data-mode', 'decor');
  await expect(w(page, 'o-sph')).not.toContainText('%');
  const dl = page.waitForEvent('download');
  await page.click('[data-testid=export-png]');
  const d = await dl;
  const file = test.info().outputPath('3d.png');
  await d.saveAs(file);
  const png = PNG.sync.read(fs.readFileSync(file));
  const sheet = (await page.locator('[data-testid=canvas-sheet]').boundingBox())!;
  const box = (await w(page, 'o-ves').locator('canvas').boundingBox())!;
  const s = png.width / sheet.width;
  const x = Math.round((box.x - sheet.x + box.width / 2) * s);
  const y = Math.round((box.y - sheet.y + box.height * 0.75) * s);
  const i = (y * png.width + x) * 4;
  // 액체(청록)가 출력에 들어 있다: 흰 배경이 아니다
  expect(png.data[i] + png.data[i + 1] + png.data[i + 2]).toBeLessThan(700);
});
