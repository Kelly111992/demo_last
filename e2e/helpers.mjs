// Utilidades compartidas por las pruebas de punta a punta.
// - El chat va a la IA de producción (/api/chat de demos-claveai.vercel.app).
// - Los guardados (/api/registro) se simulan para no ensuciar la base real.
export const PROD = 'https://demos-claveai.vercel.app';

export async function prepararPagina(page) {
  const dialogos = [];
  page.on('dialog', async (d) => { dialogos.push(d.message()); await d.dismiss(); });
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.route('**/api/chat', async (route) => {
    // Si el freno de /api/chat responde 429, se espera el minuto y se reintenta una vez.
    let r = await route.fetch({ url: PROD + '/api/chat' });
    if (r.status() === 429) { await new Promise((ok) => setTimeout(ok, 61_000)); r = await route.fetch({ url: PROD + '/api/chat' }); }
    await route.fulfill({ response: r });
  });
  const registros = [];
  await page.route('**/api/registro', async (route) => {
    registros.push(JSON.parse(route.request().postData() || '{}'));
    await route.fulfill({ status: 201, contentType: 'application/json', body: '{"ok":true}' });
  });
  return { dialogos, errores, registros };
}

// Escribe un mensaje como lo haría una persona y espera la respuesta del bot.
export async function decir(page, texto) {
  const antes = await page.locator('#chatMessages .msg.bot').count();
  await page.locator('#chatInput').fill(texto);
  await page.locator('#chatInput').press('Enter');
  await page.waitForFunction((n) => {
    const bots = document.querySelectorAll('#chatMessages .msg.bot:not(#typingIndicator)');
    return bots.length > n && !document.getElementById('typingIndicator');
  }, antes, { timeout: 60_000 });
  await page.waitForTimeout(400);
  const bots = page.locator('#chatMessages .msg.bot .msg-bubble');
  return (await bots.last().innerText()).trim();
}

// ¿Lo último del chat está a la vista? (no hay que hacer scroll para leerlo)
export async function ultimoVisible(page) {
  return page.evaluate(() => {
    const c = document.getElementById('chatMessages');
    const last = c.lastElementChild;
    if (!last) return true;
    const cb = c.getBoundingClientRect(), lb = last.getBoundingClientRect();
    return lb.bottom <= cb.bottom + 4 && lb.bottom <= innerHeight + 4;
  });
}

// Guarda la conversación en e2e-transcripciones/<prueba>.md para leerla con calma.
import { mkdir, writeFile } from 'node:fs/promises';
export async function guardarTranscripcion(info, turnos, datos = {}) {
  await mkdir('e2e-transcripciones', { recursive: true });
  const nombre = info.titlePath.slice(1).join(' · ').replace(/[^\p{L}\p{N} ·-]/gu, '').slice(0, 120);
  const cuerpo = `# ${info.titlePath.slice(1).join(' · ')}\n\n` +
    turnos.map(([q, t]) => `**${q}:** ${t}`).join('\n\n') +
    `\n\n---\n\`\`\`json\n${JSON.stringify(datos, null, 2)}\n\`\`\`\n`;
  await writeFile(`e2e-transcripciones/${nombre}.md`, cuerpo);
}

// Un turno de conversación: el cliente dice algo, se anota lo que contesta el agente.
export async function turno(page, t, texto) {
  t.push(['cliente', texto]);
  const r = await decir(page, texto);
  t.push(['agente', r]);
  return r;
}

// Revisa que las cantidades que DICE el agente cuadren con el carrito real.
// palabras: { birria: 2, agua: 2 } → busca "dos birrias", "2 aguas", etc.
const NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8 };
export function cantidadesDichas(texto, palabras) {
  const fuera = [];
  for (const [palabra, esperado] of Object.entries(palabras)) {
    const re = new RegExp(`\\b(\\d+|${Object.keys(NUM).join('|')})\\s+(?:orden(?:es)? de\\s+)?${palabra}`, 'gi');
    for (const m of texto.matchAll(re)) {
      const n = /\d/.test(m[1]) ? parseInt(m[1], 10) : NUM[m[1].toLowerCase()];
      if (n !== esperado) fuera.push(`dijo "${m[0]}" y en el carrito hay ${esperado}`);
    }
  }
  return fuera;
}
