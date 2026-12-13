// Restaurante (La Mesa Bonita). Dos grupos:
//  - acciones: se le pasan respuestas armadas a parseAICommands (sin IA) → siempre igual.
//  - @ia: conversaciones reales con la IA de producción; se guardan las transcripciones.
import { test, expect } from '@playwright/test';
import { prepararPagina, decir, turno, ultimoVisible, guardarTranscripcion, cantidadesDichas } from './helpers.mjs';

const URL = '/demos/restaurante/index.html';
const carrito = (page) => page.evaluate(() => state.cart.map((i) => ({ id: i.id, qty: i.qty, notes: i.notes || '' })));

test.describe('restaurante · acciones', () => {
  test('cantidad con ×N agrega varias piezas', async ({ page }) => {
    await prepararPagina(page); await page.goto(URL);
    await page.evaluate(() => parseAICommands('Sale. [ADD:1x2][ADD:7x2][ADD:5:sin cilantro]'));
    expect(await carrito(page)).toEqual([
      { id: 1, qty: 2, notes: '' }, { id: 7, qty: 2, notes: '' }, { id: 5, qty: 1, notes: 'sin cilantro' },
    ]);
  });

  test('repetir [ADD] sigue funcionando', async ({ page }) => {
    await prepararPagina(page); await page.goto(URL);
    await page.evaluate(() => parseAICommands('[ADD:4][ADD:4][ADD:8]'));
    expect(await carrito(page)).toEqual([{ id: 4, qty: 2, notes: '' }, { id: 8, qty: 1, notes: '' }]);
  });

  test('[TIPO] registra mesa/llevar/domicilio sin mandar otro mensaje', async ({ page }) => {
    await prepararPagina(page); await page.goto(URL);
    const antes = await page.locator('#chatMessages .msg.user').count();
    await page.evaluate(() => parseAICommands('Perfecto, para mesa. [TIPO:mesa]'));
    expect(await page.evaluate(() => state.orderType)).toBe('mesa');
    await expect(page.locator('.order-type-btn.active[data-type="mesa"]').first()).toBeAttached();
    expect(await page.locator('#chatMessages .msg.user').count()).toBe(antes);
  });

  test('[DIRECCION] guarda la dirección de entrega', async ({ page }) => {
    await prepararPagina(page); await page.goto(URL);
    await page.evaluate(() => parseAICommands('[TIPO:domicilio][DIRECCION:Juárez 100, Tlaquepaque]'));
    expect(await page.evaluate(() => state.address)).toBe('Juárez 100, Tlaquepaque');
  });

  test('confirmar sin tipo de pedido lo pregunta en el chat, sin aviso emergente', async ({ page }) => {
    const st = await prepararPagina(page); await page.goto(URL);
    await page.evaluate(() => { parseAICommands('[ADD:1][RESUMEN]'); });
    await page.locator('.ticket-btn-confirm').click();
    expect(st.dialogos).toEqual([]);
    await expect(page.locator('#chatMessages .msg.bot .msg-bubble').last()).toContainText(/mesa|llevar|domicilio/i);
    // Al decir el tipo, el pedido se confirma solo.
    await page.evaluate(() => parseAICommands('Sale, para llevar. [TIPO:llevar]'));
    await expect(page.locator('.order-receipt')).toBeVisible();
    expect(st.registros.some((r) => r.tipo === 'pedido')).toBe(true);
  });

  test('domicilio sin dirección la pide en el chat', async ({ page }) => {
    const st = await prepararPagina(page); await page.goto(URL);
    await page.evaluate(() => parseAICommands('[ADD:3][TIPO:domicilio][RESUMEN]'));
    await page.locator('.ticket-btn-confirm').click();
    expect(st.dialogos).toEqual([]);
    await expect(page.locator('#chatMessages .msg.bot .msg-bubble').last()).toContainText(/direcci/i);
    await page.evaluate(() => parseAICommands('[DIRECCION:Morelos 55, Centro]'));
    await expect(page.locator('.order-receipt')).toBeVisible();
  });

  test('[RESERVA] registra la reservación y la guarda', async ({ page }) => {
    const st = await prepararPagina(page); await page.goto(URL);
    await page.evaluate(() => parseAICommands('Listo. [RESERVA:4|hoy|21:00|cumpleaños]'));
    expect(await page.evaluate(() => ({ p: state.reservation.people, h: state.reservation.time, o: state.reservation.occasion })))
      .toEqual({ p: '4', h: '21:00', o: 'cumpleaños' });
    await expect.poll(() => st.registros.filter((r) => r.tipo === 'reservacion').length).toBe(1);
    expect(await page.locator('#chatMessages .msg.user').count()).toBe(0);
  });

  test('la tarjeta "Tu pedido" muestra los nombres completos', async ({ page }) => {
    await prepararPagina(page); await page.goto(URL);
    await page.evaluate(() => parseAICommands('[ADD:1x2][ADD:7x2][ADD:5:sin cilantro][ADD:10][RESUMEN]'));
    const nombres = page.locator('.order-ticket .ticket-item-name');
    await expect(nombres).toHaveCount(4);
    for (const el of await nombres.all()) {
      const cortado = await el.evaluate((e) => e.scrollWidth > e.clientWidth + 1);
      expect(cortado, await el.innerText()).toBe(false);
    }
    await expect(page.locator('.order-ticket')).toContainText('Birria de res');
    await expect(page.locator('.order-ticket')).toContainText('Churros con chocolate');
    await expect(page.locator('.order-ticket')).toContainText('sin cilantro');
    await expect.poll(() => ultimoVisible(page)).toBe(true);
  });

  test('no se ven comandos ni código en las burbujas', async ({ page }) => {
    await prepararPagina(page); await page.goto(URL);
    const limpio = await page.evaluate(() => parseAICommands('Sale. [ADD:1x2][TIPO:mesa][NOTE:1:fría][RESERVA:2|mañana|14:00|]'));
    expect(limpio).not.toMatch(/\[|\]/);
  });
});

test.describe('restaurante · conversaciones con la IA @ia', () => {
  test('pedido de Kelly: 2 birrias, 2 aguas, tostadas sin cilantro, para mesa', async ({ page }, info) => {
    const st = await prepararPagina(page); await page.goto(URL);
    const t = [];
    await turno(page, t, 'Quiero 2 birrias de res, 2 aguas de jamaica y unas tostadas de tinga sin cilantro');
    await turno(page, t, 'las birrias con todo, así está bien');
    await turno(page, t, 'es para mesa');
    const c = await carrito(page);
    await guardarTranscripcion(info, t, { carrito: c, tipo: await page.evaluate(() => state.orderType) });
    const qty = (id) => c.filter((i) => i.id === id).reduce((a, i) => a + i.qty, 0);
    expect(qty(1), 'birrias').toBe(2);
    expect(qty(7), 'aguas').toBe(2);
    expect(qty(5), 'tostadas').toBe(1);
    expect(c.find((i) => i.id === 5)?.notes || '', 'nota de las tostadas').toMatch(/cilantro/i);
    expect(await page.evaluate(() => state.orderType)).toBe('mesa');
    const dichos = t.filter(([q]) => q === 'agente').slice(-1).map(([, x]) => x).join(' ');
    expect(cantidadesDichas(dichos, { birria: qty(1), agua: qty(7) }), 'lo que dice cuadra con el carrito').toEqual([]);
    // Confirmar desde la tarjeta: sin aviso, con recibo.
    const ticket = page.locator('.ticket-btn-confirm').last();
    if (await ticket.isVisible().catch(() => false)) await ticket.click();
    else await decir(page, 'confirmo');
    expect(st.dialogos).toEqual([]);
    await expect.poll(() => ultimoVisible(page)).toBe(true);
  });

  test('quitar un platillo baja el total', async ({ page }, info) => {
    await prepararPagina(page); await page.goto(URL);
    const t = [];
    await turno(page, t, 'Quiero 2 tacos con salsa verde suaves y un pozole sin cebolla');
    const total1 = await page.evaluate(() => getCartTotal());
    await turno(page, t, 'mejor quita el pozole');
    const c = await carrito(page);
    await guardarTranscripcion(info, t, { carrito: c, total1, total2: await page.evaluate(() => getCartTotal()) });
    expect(c.some((i) => i.id === 3), 'ya no hay pozole').toBe(false);
    expect(c.find((i) => i.id === 4)?.qty, 'siguen 2 tacos').toBe(2);
    expect(await page.evaluate(() => getCartTotal())).toBe(total1 - 145);
  });

  test('reservación por chat queda registrada', async ({ page }, info) => {
    const st = await prepararPagina(page); await page.goto(URL);
    const t = [];
    await turno(page, t, 'Quiero reservar mesa para 4 personas hoy a las 9 de la noche, es un cumpleaños');
    if (!(await page.evaluate(() => !!state.reservation))) {
      await turno(page, t, 'sí, confírmala por favor');
    }
    const r = await page.evaluate(() => state.reservation);
    await guardarTranscripcion(info, t, { reservacion: r });
    expect(r, 'hay reservación').toBeTruthy();
    expect(String(r.people)).toBe('4');
    await expect.poll(() => st.registros.filter((x) => x.tipo === 'reservacion').length).toBe(1);
  });

  test('pregunta de domicilio responde con los datos reales del menú', async ({ page }, info) => {
    await prepararPagina(page); await page.goto(URL);
    const r = await decir(page, '¿Hacen domicilio? ¿cuánto cuesta el envío?');
    await guardarTranscripcion(info, [['cliente', '¿Hacen domicilio? ¿cuánto cuesta el envío?'], ['agente', r]], {});
    expect(r).toMatch(/150|400/);
  });
});
