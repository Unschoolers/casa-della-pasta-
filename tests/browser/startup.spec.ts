import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
test('production build boots both renderers and accepts gameplay input', async ({ page }) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  // Shader compilation and exhausted WebGL resources can fail without throwing JS exceptions.
  page.on('console', message => {
    if (message.type() === 'error' && /three\.js|webgl|shader|gl_invalid|gl_out_of_memory/i.test(message.text())) {
      errors.push(message.text());
    }
  });
  await page.goto('/');
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const expectedVersion = process.env.GITHUB_ACTIONS === 'true'
    ? `v${version} · build ${process.env.GITHUB_RUN_NUMBER}.${process.env.GITHUB_RUN_ATTEMPT} · ${process.env.GITHUB_SHA?.slice(0, 7)}`
    : `v${version} · local`;
  await expect(page.locator('#app-version')).toHaveText(expectedVersion);
  await expect(page.locator('#app-version')).toBeVisible();
  const start = page.locator('#start-btn');
  await expect(start).toHaveText('ENTRER', { timeout: 150000 });
  await expect(page.locator('body > canvas')).toHaveCount(1);
  const nativeResolution = await page.locator('body > canvas').evaluate((canvas: HTMLCanvasElement) => ({ width: canvas.width, height: canvas.height, expectedWidth: Math.floor(innerWidth * devicePixelRatio), expectedHeight: Math.floor(innerHeight * devicePixelRatio) }));
  expect(nativeResolution.width).toBe(nativeResolution.expectedWidth);
  expect(nativeResolution.height).toBe(nativeResolution.expectedHeight);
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
  // Exercise light visibility changes while rotating in place through more than 360°.
  // A single pointer move per sweep avoids redundant software-rendered intermediate frames.
  const renderedFrame=()=>page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const viewport = await page.locator('body > canvas').boundingBox();
  if (!viewport) throw new Error('Missing world canvas bounds');
  const left = viewport.x + viewport.width * .25;
  const right = viewport.x + viewport.width * .75;
  const y = viewport.y + viewport.height * .42;
  const sweeps = Math.ceil((2 * Math.PI + .2) / ((right - left) * .004));
  for (let i = 0; i < sweeps; i++) {
    await page.mouse.move(left, y);
    await page.mouse.down();
    await page.mouse.move(right, y);
    await page.mouse.up();
    await renderedFrame();
  }
  const debug = page.locator('#render-diagnostics');
  await debug.locator('summary').click();
  await expect(debug).toContainText('maxTextures');
  const surface = debug.getByLabel('Surface debug mode');
  await surface.selectOption('no-normal-maps');
  await expect(debug).toContainText('"surfaceMode": "no-normal-maps"');
  await renderedFrame();
  await surface.selectOption('unlit');
  await expect(debug).toContainText('"surfaceMode": "unlit"');
  await renderedFrame();
  const shadows=debug.getByLabel('Enable shadows');
  await shadows.uncheck();
  await expect(debug).toContainText('"shadowsEnabled": false');
  await renderedFrame();
  await debug.getByRole('button',{name:'Reset rendering'}).click();
  await expect(debug).toContainText('"surfaceMode": "normal"');
  await expect(debug).toContainText('"shadowsEnabled": true');
  await renderedFrame();
  await page.keyboard.press('F9');
  await expect(debug.getByRole('button',{name:/Bug signalé/})).toBeVisible();
  const downloadPromise=page.waitForEvent('download');
  await debug.getByRole('button',{name:'Export JSON (F8)'}).click();
  const download=await downloadPromise;
  const file=await download.path();
  if(!file)throw new Error('Diagnostic JSON unavailable');
  const report=JSON.parse(readFileSync(file,'utf8'));
  expect(report.build).toBe(expectedVersion);
  expect(report.history.length).toBeGreaterThan(0);
  expect(report.state.warmup.textures).toBeGreaterThan(0);
  expect(report.state.warmup.variants).toBe(1);
  expect(report.state.stableLighting.prepared).toBe(report.state.stableLighting.total);
  expect(report.state.stableLighting.total).toBeGreaterThan(0);
  expect(report.state.stableLighting.layers).toBe(report.state.stableLighting.total*6);
  expect(report.state.stableLighting.faceSize).toBe(1024);
  expect(report.state.stableLighting.requiredSamplers).toBeLessThanOrEqual(report.state.maxTextures);
  expect(report.state.stableLighting.activeLights).toBe(report.state.pointLights);
  expect(report.frameTrace.recent.every((frame:{pendingShadows:number[]})=>frame.pendingShadows.length===0)).toBe(true);
  expect(report.state.warmup.initialViews).toBeGreaterThan(0);
  expect(report.state.warmup.elapsedMs).toBeGreaterThan(0);
  expect(report.state.warmup.firstDraw.objects).toBeGreaterThan(0);
  expect(report.shaderTrace.enabled).toBe(true);
  expect(report.shaderTrace.counts.compileShader).toBeGreaterThan(0);
  expect(report.shaderTrace.counts.linkProgram).toBeGreaterThan(0);
  const arrayPrograms=report.shaderTrace.programs.filter((p:{samplers:Record<string,unknown>})=>'casaShadowAtlas' in p.samplers);
  expect(arrayPrograms.length).toBeGreaterThan(0);
  expect(arrayPrograms.every((p:{samplerUnits:number})=>p.samplerUnits<=report.state.stableLighting.requiredSamplers)).toBe(true);
  expect(report.state.camera.position).toHaveLength(3);
  expect(report.schema).toBe(2);
  expect(report.markers).toHaveLength(1);
  expect(report.frameTrace.recent.length).toBeGreaterThan(0);
  expect(report.frameTrace.worst.length).toBeGreaterThan(0);
  expect(report.frameTrace.recent.at(-1).phases.threeRender).toBeGreaterThanOrEqual(0);
  expect(report.lightCatalog.length).toBeGreaterThan(0);
  expect(typeof report.gpuTimer.supported).toBe('boolean');
  expect(errors).toEqual([]);
});
