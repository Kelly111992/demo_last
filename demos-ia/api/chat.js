/**
 * POST /api/chat — las demos le hablan a la IA por aquí (OpenRouter).
 * La llave (OPENROUTER_API_KEY) vive en Vercel. Para que nadie más la use:
 *  - solo acepta peticiones del portafolio, sus vistas previas o localhost;
 *  - limita el tamaño de instrucciones, mensajes, historial y respuesta;
 *  - frena a quien mande más de 40 mensajes por minuto desde una misma conexión.
 */
const https = require('https');
const { esOrigenNuestro } = require('./_lib/origen.js');

const LIMITES = {
  system: 12_000,    // caracteres de instrucciones (el mayor de hoy, restaurante, ~8,500)
  mensaje: 8_000,    // caracteres por mensaje (la página de IA permite pegar textos)
  historial: 30,     // mensajes más recientes que se mandan a la IA
  tokens: 1_200,     // largo máximo de la respuesta
  porMinuto: 40,     // mensajes por minuto desde una misma conexión (elegido por Claude 13-dic-2026; Kelly puede ajustarlo)
};
const MODELO = process.env.MODEL || 'openai/gpt-5.6-luna';

function validar(body) {
  if (!body || typeof body !== 'object') return { error: 'Cuerpo inválido' };
  const { system, messages } = body;
  if (system !== undefined && typeof system !== 'string') return { error: 'system inválido' };
  if ((system || '').length > LIMITES.system) return { error: 'Instrucciones demasiado largas' };
  if (!Array.isArray(messages) || messages.length === 0) return { error: 'messages requerido' };
  for (const m of messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) return { error: 'Rol inválido' };
    if (typeof m.content !== 'string' || !m.content.trim()) return { error: 'Mensaje vacío' };
    if (m.content.length > LIMITES.mensaje) return { error: 'Mensaje demasiado largo' };
  }
  let recientes = messages.slice(-LIMITES.historial).map(({ role, content }) => ({ role, content }));
  while (recientes.length && recientes[0].role !== 'user') recientes = recientes.slice(1);
  if (!recientes.length) return { error: 'messages requerido' };
  return { system: system || 'Eres un asistente útil.', messages: recientes };
}

function ipDe(req) {
  const h = req.headers || {};
  return String(h['x-forwarded-for'] || h['x-real-ip'] || '').split(',')[0].trim() || 'sin-ip';
}

// Llama a OpenRouter y devuelve { text }.
function llamarOpenRouter(payload) {
  const key = (process.env.OPENROUTER_API_KEY || '').trim();
  if (!key) return Promise.reject(new Error('Falta OPENROUTER_API_KEY'));
  const body = JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'openrouter.ai', path: '/api/v1/chat/completions', method: 'POST',
      headers: {
        'Content-Type': 'application/json', Authorization: `Bearer ${key}`,
        'HTTP-Referer': 'https://demos-claveai.vercel.app', 'X-Title': 'ClaveAI Demos',
        'Content-Length': Buffer.byteLength(body),
      },
    }, (r) => {
      let data = '';
      r.on('data', (c) => (data += c));
      r.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.error) return reject(new Error(json.error.message || 'error del proveedor'));
          const text = json.choices?.[0]?.message?.content || '';
          if (!text) console.warn('chat: respuesta vacía', json.choices?.[0]?.finish_reason);
          resolve({ text });
        } catch (e) { reject(new Error('respuesta ilegible del proveedor')); }
      });
    });
    req.on('error', reject);
    req.setTimeout(60_000, () => req.destroy(new Error('tiempo agotado')));
    req.write(body);
    req.end();
  });
}

function crearHandler({ llamarModelo = llamarOpenRouter, ahora = Date.now } = {}) {
  const ventanas = new Map(); // ip → { inicio, cuenta }

  function frenado(ip) {
    const t = ahora();
    const v = ventanas.get(ip);
    if (!v || t - v.inicio >= 60_000) { ventanas.set(ip, { inicio: t, cuenta: 1 }); }
    else if (v.cuenta >= LIMITES.porMinuto) return true;
    else v.cuenta++;
    if (ventanas.size > 5_000) for (const [k, x] of ventanas) if (t - x.inicio >= 60_000) ventanas.delete(k);
    return false;
  }

  return async function chat(req, res) {
    const origin = req.headers && req.headers.origin;
    const nuestro = esOrigenNuestro(origin);
    if (nuestro) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Método no permitido' }); }
    if (!nuestro) return res.status(403).json({ error: 'Origen no permitido' });

    const v = validar(req.body);
    if (v.error) return res.status(400).json({ error: v.error });
    if (frenado(ipDe(req))) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({ error: 'Demasiados mensajes seguidos. Espera un minuto, por favor.' });
    }

    try {
      const { text } = await llamarModelo({
        model: MODELO, max_tokens: LIMITES.tokens,
        messages: [{ role: 'system', content: v.system }, ...v.messages],
      });
      return res.status(200).json({ content: [{ type: 'text', text }] });
    } catch (e) {
      console.error('chat:', e && e.message);
      return res.status(502).json({ error: 'La IA no respondió. Intenta de nuevo en un momento.' });
    }
  };
}

const handler = crearHandler();
handler.crearHandler = crearHandler;
handler.LIMITES = LIMITES;
module.exports = handler;
