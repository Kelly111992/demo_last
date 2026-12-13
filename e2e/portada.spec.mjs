// Portada: la imagen del hero se ve completa (sin recortes) en compu y en celular.
import { test, expect } from '@playwright/test';

for (const [ancho, alto] of [[1440, 900], [1280, 800], [1920, 1080], [390, 844]]) {
  test(`la imagen del hero se ve completa a ${ancho}px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto('/');
    const img = page.locator('.hero__shot img');
    await expect(img).toBeVisible();
    const r = await img.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const fit = getComputedStyle(el).objectFit;
      return { caja: b.width / b.height, natural: el.naturalWidth / el.naturalHeight, fit, der: b.right, izq: b.left, vw: innerWidth };
    });
    // Si se recorta (cover), la caja debe tener la misma proporción que la foto.
    if (r.fit === 'cover') expect(Math.abs(r.caja - r.natural), `proporción caja ${r.caja.toFixed(3)} vs foto ${r.natural.toFixed(3)}`).toBeLessThan(0.02);
    expect(r.der, 'no se sale por la derecha').toBeLessThanOrEqual(r.vw + 1);
    expect(r.izq, 'no se sale por la izquierda').toBeGreaterThanOrEqual(-1);
  });
}
