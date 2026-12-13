// Pruebas de interfaz del chat en las 8 demos. No usan la IA: meten burbujas
// directo con ClaveAI.addBubble, así que dan siempre el mismo resultado.
import { test, expect } from '@playwright/test';
import { DEMOS } from './demos.mjs';
import { prepararPagina, ultimoVisible } from './helpers.mjs';

async function abrirChat(page, id) {
  await page.goto(`/demos/${id}/index.html`);
  // En celular el chat vive en una pestaña; se abre si existe.
  const tab = page.locator('.mobile-nav button, .mobile-tab').filter({ hasText: /chat/i }).first();
  if (await tab.isVisible().catch(() => false)) await tab.click();
  await expect(page.locator('#chatMessages')).toBeVisible();
}

for (const demo of DEMOS) {
  test.describe(`${demo.id}`, () => {
    test(`carga con bienvenida y sin errores @celular`, async ({ page }) => {
      const st = await prepararPagina(page);
      await abrirChat(page, demo.id);
      await expect(page.locator('#chatMessages .msg.bot').first()).toBeVisible();
      await expect(page.locator('#chatInput')).toBeVisible();
      expect(st.errores, 'errores de JavaScript').toEqual([]);
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(sobra, 'nada se sale a lo ancho').toBeLessThanOrEqual(1);
    });

    test(`lo último del chat siempre queda a la vista @celular`, async ({ page }) => {
      await prepararPagina(page);
      await abrirChat(page, demo.id);
      const alto0 = await page.locator('#chatMessages').evaluate((c) => c.clientHeight);
      for (let i = 1; i <= 14; i++) {
        await page.evaluate((i) => ClaveAI.addBubble(`Mensaje de prueba número ${i}, con texto suficiente para ocupar una línea.`, i % 2 ? 'user' : 'bot'), i);
        await page.waitForTimeout(60);
      }
      const alto1 = await page.locator('#chatMessages').evaluate((c) => c.clientHeight);
      expect(alto1, 'la caja del chat no crece con los mensajes').toBeLessThanOrEqual(alto0 + 2);
      await expect.poll(() => ultimoVisible(page), { message: 'el último mensaje se ve sin hacer scroll' }).toBe(true);
      const paginaSeMueve = await page.evaluate(() => scrollY);
      expect(paginaSeMueve, 'la página completa no se desplaza').toBe(0);
    });

    test(`tarjetas extra del agente también quedan a la vista`, async ({ page }) => {
      await prepararPagina(page);
      await abrirChat(page, demo.id);
      for (let i = 0; i < 10; i++) await page.evaluate(() => ClaveAI.addBubble('Relleno para llenar el chat de mensajes.', 'bot'));
      // Simula lo que hacen las demos al pintar una tarjeta propia (pedido, cita…)
      await page.evaluate(() => {
        const d = document.createElement('div');
        d.className = 'msg bot'; d.id = 'tarjetaPrueba';
        d.innerHTML = '<div class="msg-content"><div class="msg-bubble" style="height:220px">Tarjeta</div></div>';
        document.getElementById('chatMessages').appendChild(d);
      });
      await expect.poll(() => ultimoVisible(page)).toBe(true);
    });

    test(`no hay avisos emergentes del navegador en el código`, async ({ page, request }) => {
      const html = await (await request.get(`/demos/${demo.id}/index.html`)).text();
      expect(html.match(/\balert\(/g) || [], 'alert() en la demo').toEqual([]);
      expect(html.match(/\bconfirm\(/g) || [], 'confirm() en la demo').toEqual([]);
    });
  });
}

test.describe('motor del chat', () => {
  test('acciones con espacios dentro de los corchetes se aplican y no se ven', async ({ page }) => {
    await prepararPagina(page);
    await page.route('**/api/chat', (route) => route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ content: [{ type: 'text', text: '¡Claro! ✨ Tu corte cuesta $250.\n[ SERVICE:corte ][ STYLIST: diana ]\n¿Qué día vienes?' }] }) }));
    await page.goto('/demos/salon/index.html');
    await page.locator('#chatInput').fill('Quiero un corte');
    await page.locator('#chatInput').press('Enter');
    const ultima = page.locator('#chatMessages .msg.bot .msg-bubble').last();
    await expect(ultima).toContainText('¿Qué día vienes?');
    await expect(ultima).not.toContainText('[');
    expect(await page.evaluate(() => ({ s: state.services.map((x) => x.id), e: state.stylist?.id }))).toEqual({ s: ['corte'], e: 'diana' });
  });

  test('una acción desconocida tampoco se le muestra al cliente', async ({ page }) => {
    await prepararPagina(page);
    await page.route('**/api/chat', (route) => route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ content: [{ type: 'text', text: 'Hola [ INVENTADO:xyz ] ¿en qué te ayudo?' }] }) }));
    await page.goto('/demos/taller/index.html');
    await page.locator('#chatInput').fill('hola');
    await page.locator('#chatInput').press('Enter');
    const ultima = page.locator('#chatMessages .msg.bot .msg-bubble').last();
    await expect(ultima).toContainText('¿en qué te ayudo?');
    await expect(ultima).not.toContainText('INVENTADO');
  });
});
