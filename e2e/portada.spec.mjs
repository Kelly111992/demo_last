import { test, expect } from '@playwright/test';

const demos = ['restaurante', 'clinica', 'hotel', 'inmobiliaria', 'salon', 'gimnasio', 'taller', 'ventas'];

for (const [width, height] of [[1440, 900], [1280, 800], [1920, 1080], [768, 1024], [390, 844], [320, 640]]) {
  test(`directorio de demos a ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const links = page.locator('#agentsGrid .demo');
    await expect(links).toHaveCount(8);
    for (const [i, slug] of demos.entries()) {
      const link = links.nth(i);
      const path = `demos/${slug}/index.html`;
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href', path);
      const box = await link.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      expect(box.height).toBeGreaterThanOrEqual(44);
      if (width === 390) expect(box.y + box.height).toBeLessThanOrEqual(height);

      const photo = width <= 760 ? link.locator('img') : page.locator('#pvImg');
      if (width > 760) {
        await link.focus();
        await expect(page.locator('#pvGo')).toHaveAttribute('href', new RegExp('/' + path + '$'));
        await expect(page.locator('blockquote')).toHaveText(await link.getAttribute('data-example'));
      } else {
        await expect(link.locator('.question')).toBeVisible();
      }
      await expect(photo).toBeVisible();
      await expect(photo).toHaveAttribute('src', new RegExp('/' + slug + '\\.webp$'));
      const image = width <= 760 ? slug + "-mini" : slug;
      await expect.poll(() => photo.evaluate(img => img.currentSrc)).toContain("/" + image + ".webp");
      await expect.poll(() => photo.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    }
  });
}

test('el filtro actualiza la selección y el enlace de la vista previa', async ({ page }) => {
  await page.goto('/');
  const filter = page.getByLabel('Filtrar por giro');
  await filter.selectOption('salud');
  await expect(page.locator('.demo:visible strong')).toHaveText(['Clínica', 'Salón de belleza', 'Gimnasio']);
  await expect(page.locator('#pvGo')).toHaveAttribute('href', /clinica\/index.html$/);
  await page.locator('.demo:visible').last().hover();
  await expect(page.locator('#pvGo')).toHaveAttribute('href', /gimnasio\/index.html$/);
  await filter.selectOption('all');
  await expect(page.locator('.demo:visible')).toHaveCount(8);
});

test('servicios y demos conservan sus rutas @celular', async ({ page, request }) => {
  await page.goto('/#sitios');
  await expect(page.locator('#sitios')).toBeVisible();
  const urls = await page.locator('a[href^="demos/"], a[href^="sitios/"]').evaluateAll(links =>
    [...new Set(links.map(link => link.href))]);
  expect(urls).toHaveLength(18);
  for (const url of urls) {
    const response = await request.get(url);
    expect(response.status(), url).toBe(200);
    expect(await response.text()).toMatch(/<title>/i);
  }
  await page.locator('summary').click();
  await expect(page.locator('#sitios')).toBeHidden();
  await page.locator('.demo').first().click();
  await expect(page).toHaveURL(/restaurante\/index.html$/);
});
