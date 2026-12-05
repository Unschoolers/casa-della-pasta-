import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
test('production build boots both renderers and accepts gameplay input', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  await expect(page.locator('#app-version')).toHaveText(`v${version}`);
  await expect(page.locator('#app-version')).toBeVisible();
  const start = page.locator('#start-btn');
  await expect(start).toHaveText('ENTRER', { timeout: 90000 });
  await expect(page.locator('body > canvas')).toHaveCount(1);
  await expect(page.locator('#phaser-hud canvas')).toHaveCount(1);
  await start.click();
  await expect(page.locator('#start-screen')).toBeHidden();
  await page.keyboard.press('KeyF');
  await expect(page.locator('#flashlight-btn')).toHaveClass(/off/);
  await page.keyboard.press('KeyF');
  await expect(page.locator('#flashlight-btn')).not.toHaveClass(/off/);
  // Repeated physical presses must each toggle; holding F must not.
  await page.keyboard.down('KeyF');
  await expect(page.locator('#flashlight-btn')).toHaveClass(/off/);
  await page.keyboard.down('KeyF');
  await expect(page.locator('#flashlight-btn')).toHaveClass(/off/);
  await page.keyboard.up('KeyF');
  await page.keyboard.press('KeyF');
  await expect(page.locator('#flashlight-btn')).not.toHaveClass(/off/);
  expect(errors).toEqual([]);
});
