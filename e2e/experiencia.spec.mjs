import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', route => route.request().url().startsWith(baseURL)
    ? route.continue() : route.abort());
});

for (const site of ['kairo', 'brasa', 'vertice']) {
  test(site + ' muestra el titular con movimiento reducido @celular', async ({ page, isMobile }) => {
    await page.goto('/sitios/' + site + '/index.html');
    const heading = page.locator('h1');
    await expect(heading).toBeInViewport();
    const box = await heading.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
    await expect(heading.locator('span').first()).toHaveCSS('opacity', '1');
    if (site === 'kairo' && isMobile) {
      await page.locator('.menu-toggle').click();
      await expect(page.locator('#nav-links a').first()).toBeInViewport();
      await page.keyboard.press('Escape');
      await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false');
    }
  });
}

test('el menú conserva sus diez fotos sin proveedores externos @celular', async ({ page, isMobile }) => {
  await page.goto('/demos/restaurante/index.html');
  if (isMobile) await page.locator('.cnav button[data-k=s]').click();
  const photos = page.locator('img.item-img');
  await expect(photos).toHaveCount(10);
  await expect.poll(() => photos.evaluateAll(items => items.every(img => img.naturalWidth > 0))).toBe(true);
});

test('la clínica tiene una foto local si falla el proveedor @celular', async ({ page }) => {
  await page.goto('/demos/clinica/index.html');
  const background = await page.locator('.msg.bot .msg-bubble').first()
    .evaluate(el => getComputedStyle(el, '::before').backgroundImage);
  expect(background).toContain('images.unsplash.com');
  expect(background).toContain('/directorio/clinica.webp');
  expect((await page.request.get('/assets/clave/directorio/clinica.webp')).ok()).toBe(true);
});
