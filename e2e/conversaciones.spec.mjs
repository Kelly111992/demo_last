// Conversaciones reales (IA de producción) en 7 demos. Cada prueba revisa lo que
// cambió en la página y guarda la transcripción en e2e-transcripciones/.
import { test, expect } from '@playwright/test';
import { prepararPagina, turno, ultimoVisible, guardarTranscripcion } from './helpers.mjs';

async function abrir(page, id) {
  const st = await prepararPagina(page);
  await page.goto(`/demos/${id}/index.html`);
  return st;
}
async function cierreComun(page, st, t) {
  expect(st.dialogos, 'sin avisos emergentes').toEqual([]);
  expect(st.errores, 'sin errores de JavaScript').toEqual([]);
  for (const [q, x] of t) if (q === 'agente') expect(x, 'no se ven comandos internos').not.toMatch(/\[[A-Z]{3,}[:\]]/);
  await expect.poll(() => ultimoVisible(page), { message: 'lo último se ve' }).toBe(true);
}

test.describe('conversaciones con la IA @ia', () => {
  test('clínica: agenda una cita completa', async ({ page }, info) => {
    const st = await abrir(page, 'clinica'); const t = [];
    await turno(page, t, 'Quiero agendar una cita de medicina general');
    await turno(page, t, 'Hoy a las 10 de la mañana');
    await turno(page, t, 'Soy Ana López, tengo 34 años, mi teléfono es 33 1234 5678');
    if (!(await page.evaluate(() => !!state.appointment))) await turno(page, t, 'Sí, confírmala');
    const s = await page.evaluate(() => ({ esp: state.specialty, slot: state.slot, pac: state.patient, cita: state.appointment }));
    await guardarTranscripcion(info, t, s);
    expect(s.esp, 'especialidad').toBeTruthy();
    expect(s.slot, 'horario').toBeTruthy();
    expect(s.pac, 'paciente').toBeTruthy();
    expect(s.cita, 'cita confirmada').toBeTruthy();
    await cierreComun(page, st, t);
  });

  test('clínica: el precio sale del catálogo ($350)', async ({ page }, info) => {
    const st = await abrir(page, 'clinica'); const t = [];
    const r = await turno(page, t, '¿Cuánto cuesta una consulta de medicina general?');
    await guardarTranscripcion(info, t);
    expect(r).toMatch(/350/);
    await cierreComun(page, st, t);
  });

  test('gimnasio: meta, IMC bien calculado e inscripción', async ({ page }, info) => {
    const st = await abrir(page, 'gimnasio'); const t = [];
    await turno(page, t, 'Quiero bajar de peso');
    await turno(page, t, 'Peso 85 kilos y mido 1.70 metros');
    await turno(page, t, 'Me quiero inscribir. Me llamo Carlos Pérez, mi correo es carlos@ejemplo.com');
    if (!(await page.evaluate(() => !!state.enrollment))) await turno(page, t, 'Sí, inscríbeme en el plan que me recomiendes');
    const s = await page.evaluate(() => ({ goal: state.goal, bmi: state.bmi, inscripcion: state.enrollment }));
    await guardarTranscripcion(info, t, s);
    expect(s.goal).toBe('peso');
    expect(Number(s.bmi?.result), 'IMC de 85 kg / 1.70 m ≈ 29.4').toBeGreaterThan(29);
    expect(Number(s.bmi?.result)).toBeLessThan(29.8);
    expect(s.inscripcion, 'inscripción').toBeTruthy();
    await cierreComun(page, st, t);
  });

  test('salón: corte con estilista y horario', async ({ page }, info) => {
    const st = await abrir(page, 'salon'); const t = [];
    await turno(page, t, 'Quiero agendar un corte de cabello esta semana');
    await turno(page, t, 'Con la estilista que tenga lugar, el jueves a las 5 de la tarde');
    if (!(await page.evaluate(() => !!state.appointment))) await turno(page, t, 'Sí, confírmalo. Me llamo Laura Gómez');
    const s = await page.evaluate(() => ({ servicios: state.services.map((x) => x.name), estilista: state.stylist?.name, cita: state.appointment, slot: state.slot }));
    await guardarTranscripcion(info, t, s);
    expect(s.servicios.length, 'servicio elegido').toBeGreaterThan(0);
    expect(s.estilista, 'estilista').toBeTruthy();
    expect(s.cita, 'cita confirmada').toBeTruthy();
    expect(s.slot?.date || '', 'respeta el día que pidió (jueves)').toMatch(/jueves/i);
    await cierreComun(page, st, t);
  });

  test('inmobiliaria: registra el perfil y agenda visita', async ({ page }, info) => {
    const st = await abrir(page, 'inmobiliaria'); const t = [];
    const r1 = await turno(page, t, 'Busco casa para comprar en Zapopan, presupuesto 4 millones');
    await turno(page, t, 'Me interesa ver el departamento de Providencia. ¿Lo puedo visitar el sábado a las 11? Me llamo Jorge Ruiz');
    if (!(await page.evaluate(() => !!state.visit))) await turno(page, t, 'Sí, agéndala por favor');
    const s = await page.evaluate(() => ({ lead: state.lead, visita: state.visit }));
    await guardarTranscripcion(info, t, s);
    expect(JSON.stringify(s.lead || {}), 'presupuesto o zona registrados').toMatch(/4|zapopan/i);
    expect(s.visita, 'visita agendada').toBeTruthy();
    // No debe presentar la casa de 8.5 M como si cupiera en 4 M.
    expect(r1, 'dice qué hay de verdad (Providencia, Andares o que no hay)').toMatch(/Providencia|4\.8|Andares|no (tengo|tenemos|hay|contamos)/i);
    if (/8\.5/.test(r1)) expect(r1, 'si menciona la de 8.5 M aclara que excede').toMatch(/exced|arriba|más de|supera|fuera|encima|mayor|sobrepasa|no (alcanza|entra)|no (tengo|tenemos|hay|cuento)/i);
    await cierreComun(page, st, t);
  });

  test('hotel: suite deluxe con desayuno, total cuadra', async ({ page }, info) => {
    const st = await abrir(page, 'hotel'); const t = [];
    await turno(page, t, 'Quiero reservar una suite deluxe para 2 personas este fin de semana');
    await turno(page, t, 'Agrégame el desayuno buffet');
    if (!(await page.evaluate(() => !!state.reservation))) await turno(page, t, 'Perfecto, confirmo la reservación');
    // La concierge puede pedir nombre y correo antes de confirmar (regla del hotel).
    if (!(await page.evaluate(() => !!state.reservation))) await turno(page, t, 'Juan Pérez, juan@ejemplo.com');
    const s = await page.evaluate(() => ({ room: state.room?.id, extras: state.extras, noches: state.dates?.nights, total: calculateTotal(), reserva: state.reservation }));
    await guardarTranscripcion(info, t, s);
    expect(s.room).toBe('deluxe');
    // "Este fin de semana" debe caer viernes a domingo (2 noches).
    const ci = await page.locator('#checkinDate').inputValue();
    expect(new Date(ci + 'T12:00:00').getDay(), `llegada ${ci} en viernes`).toBe(5);
    expect(s.noches).toBe(2);
    expect(s.extras).toContain('desayuno');
    expect(s.reserva, 'reservación con folio').toBeTruthy();
    expect(s.reserva.total, 'total de la reservación = total calculado').toBe(s.total);
    await cierreComun(page, st, t);
  });

  test('taller: diagnóstico de frenos, auto registrado y cita', async ({ page }, info) => {
    const st = await abrir(page, 'taller'); const t = [];
    const r1 = await turno(page, t, 'Mi carro hace un ruido raro al frenar');
    await turno(page, t, 'Es un Nissan Versa 2019 con 60 mil kilómetros');
    await turno(page, t, 'Agéndame mañana a las 9 de la mañana para revisarlo');
    const s = await page.evaluate(() => ({ auto: state.vehicle, servicios: state.services.map((x) => x.name), cita: state.appointment }));
    await guardarTranscripcion(info, t, s);
    expect(r1, 'el diagnóstico habla de frenos').toMatch(/fren|balata|disco/i);
    expect(s.auto?.brand || '', 'marca registrada').toMatch(/nissan/i);
    expect(s.cita, 'cita agendada').toBeTruthy();
    await cierreComun(page, st, t);
  });

  test('ventas: entiende el giro y agenda la demo', async ({ page }, info) => {
    const st = await abrir(page, 'ventas'); const t = [];
    const r1 = await turno(page, t, 'Tengo un restaurante y quiero más clientes');
    await turno(page, t, 'Me llamo Sofía Treviño, el restaurante se llama El Rincón y somos 12 empleados');
    await turno(page, t, 'Agendemos una demo el martes a las 10 de la mañana');
    const s = await page.evaluate(() => ({ lead: state.lead, demo: state.demoScheduled }));
    await guardarTranscripcion(info, t, s);
    expect(s.lead?.industry || r1, 'reconoce el giro restaurante').toMatch(/restaurant/i);
    expect(s.lead?.name || '', 'nombre del prospecto').toMatch(/sof/i);
    expect(s.demo, 'demo agendada').toBeTruthy();
    await cierreComun(page, st, t);
  });
});

test.describe('acciones sin IA', () => {
  test('hotel: [FECHAS] cambia llegada, salida y noches', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-10T16:00:00Z'));
    await prepararPagina(page); await page.goto('/demos/hotel/index.html');
    await page.evaluate(() => onBotReply('Listo. [FECHAS:2026-12-18:2026-12-20]'));
    await expect(page.locator('#checkinDate')).toHaveValue('2026-12-18');
    expect(await page.evaluate(() => state.dates.nights)).toBe(2);
  });
  test('hotel: [FECHAS] con salida antes de la llegada no hace nada', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-10T16:00:00Z'));
    await prepararPagina(page); await page.goto('/demos/hotel/index.html');
    const antes = await page.locator('#checkinDate').inputValue();
    await page.evaluate(() => onBotReply('[FECHAS:2026-12-20:2026-12-18]'));
    await expect(page.locator('#checkinDate')).toHaveValue(antes);
  });
});

test.describe('acciones sin IA · salón', () => {
  test('[SLOT:jueves 5pm] guarda el día y la hora', async ({ page }) => {
    await prepararPagina(page); await page.goto('/demos/salon/index.html');
    await page.evaluate(() => onBotReply('[SERVICE:corte][STYLIST:diana][SLOT:jueves 5pm][CONFIRM]'));
    expect(await page.evaluate(() => state.slot)).toEqual({ date: 'jueves', time: '5pm' });
  });
  test('el horario dicho en un turno se respeta al confirmar en el siguiente', async ({ page }) => {
    await prepararPagina(page); await page.goto('/demos/salon/index.html');
    await page.evaluate(() => onBotReply('[SERVICE:corte][STYLIST:diana][SLOT:jueves 5pm] ¿Confirmamos?'));
    await page.evaluate(() => onBotReply('¡Listo! [CONFIRM]'));
    expect(await page.evaluate(() => state.slot)).toEqual({ date: 'jueves', time: '5pm' });
  });
  test('[SLOT:5pm] sin día es hoy', async ({ page }) => {
    await prepararPagina(page); await page.goto('/demos/salon/index.html');
    await page.evaluate(() => onBotReply('[SERVICE:corte][STYLIST:diana][SLOT:5pm][CONFIRM]'));
    expect(await page.evaluate(() => state.slot)).toEqual({ date: 'hoy', time: '5pm' });
  });
});
