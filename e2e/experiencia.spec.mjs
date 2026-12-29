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

test('el carrito móvil distingue notas, actualiza el total y vuelve al chat @celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/demos/restaurante/index.html');
  await page.locator('.cnav [data-k=s]').click();
  const bar = page.locator('.menu-cart');
  await expect(bar).toBeHidden();
  for (const notes of ['sin cebolla', "salsa d'ajo"]) {
    await page.locator('.plus-btn').first().click();
    await page.locator('#notesInput').fill(notes);
    await page.locator('#notesSubmit').click();
  }
  await expect(bar).toContainText('$370');
  await expect(bar).toBeInViewport();
  await bar.click();
  await page.locator('.qty-btn').last().click();
  await expect(page.locator('#cartTotal')).toHaveText('$555');
  await page.locator('.cart-item').last().locator('.qty-btn').first().click();
  await expect(page.locator('.qty-val')).toHaveText(['1','1']);
  await page.locator('.back-to-menu').click();
  await expect(bar).toContainText('2 productos');
  await bar.click();
  await page.locator('#confirmOrderBtn').click();
  await expect(page.locator('.chat-main')).toBeVisible();
  await expect(page.locator('#chatMessages')).toContainText('para llevar');
  await page.locator('.cnav [data-k=d]').click();
  for (let i = 0; i < 2; i++) await page.locator('.qty-btn').first().click();
  await expect(page.locator('#cnavBadge')).toBeHidden();
  await page.locator('.back-to-menu').click();
  await expect(bar).toBeHidden();
});

test('el menú pequeño deja comprar el último platillo y combina filtros @celular', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/demos/restaurante/index.html');
  await page.locator('.cnav [data-k=s]').click();
  await page.locator('.plus-btn').last().click();
  await page.locator('#notesSubmit').click();
  await expect(page.locator('.menu-cart')).toContainText('$70');
  await page.locator('[data-dietary=postres]').click();
  await expect(page.locator('.menu-item:visible')).toHaveCount(2);
  await page.locator('#mobileSearch').fill('birria');
  await expect(page.locator('#emptyMenu')).toBeVisible();
  await page.locator('#emptyMenu button').click();
  await expect(page.locator('.menu-item:visible')).toHaveCount(10);
  await page.locator('#mobileSearch').fill('consome');
  await expect(page.locator('.menu-item:visible')).toHaveCount(1);
  await expect(page.locator('.menu-item:visible')).toContainText('Birria');
});
