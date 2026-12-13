// /api/admin — login del panel y lectura de lo que guardaron las demos.
//   POST {accion:'login', password}  → cookie de sesión
//   POST {accion:'logout'}           → borra la cookie
//   GET ?vista=sesion                → 200 si hay sesión
//   GET ?vista=conversaciones[&despues=<id>]  (solo los mensajes con id mayor)
//   GET ?vista=contexto&sesion=<uuid> → pedidos (con platillos) y reservaciones
const auth = require('./_lib/auth.js');
const { UUID } = require('./_lib/registro.js');
const { origenPermitido, leerCuerpo } = require('./_lib/db.js');
const { crearFreno, ipDe } = require('./_lib/freno.js');
const crypto = require('crypto');

const ENTERO = /^\d{1,18}$/;
// Intentos fallidos de contraseña por conexión antes de bloquearla un rato.
// Umbral elegido por Claude el 13-dic-2026; Kelly puede ajustarlo.
const INTENTOS_LOGIN = 5;
const VENTANA_LOGIN_MS = 15 * 60 * 1000;

const huella = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

// Sesiones cerradas con "Salir": se guarda la huella del token (no el token)
// hasta que vence, para que la cookie ya no sirva aunque alguien la haya copiado.
function sesionesEnMemoria() {
  const cerradas = new Set();
  return { cerrar: async (h) => { cerradas.add(h); }, estaCerrada: async (h) => cerradas.has(h) };
}
function sesionesNeon(db, asegurarEsquema) {
  return {
    async cerrar(h, expMs) {
      await asegurarEsquema();
      await db().query('delete from admin_sesiones_cerradas where expira < now()', []);
      await db().query('insert into admin_sesiones_cerradas (huella, expira) values ($1, to_timestamp($2::bigint / 1000.0)) on conflict do nothing', [h, expMs]);
    },
    async estaCerrada(h) {
      await asegurarEsquema();
      const filas = await db().query('select 1 from admin_sesiones_cerradas where huella = $1', [h]);
      return filas.length > 0;
    },
  };
}

function crearHandler({ sql, asegurarEsquema, password, sesiones = sesionesEnMemoria(), ahora = Date.now, espera = 400 }) {
  const db = () => (typeof sql === 'function' && !sql.query ? sql() : sql);
  const fallos = crearFreno({ limite: INTENTOS_LOGIN, ventanaMs: VENTANA_LOGIN_MS, ahora });

  return async function admin(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const q = req.query || {};

    if (req.method === 'POST') {
      if (!origenPermitido(req.headers && req.headers.origin)) return res.status(403).json({ error: 'Origen no permitido' });
      const body = leerCuerpo(req) || {};
      if (body.accion === 'logout') {
        const token = auth.leerCookie(req);
        if (auth.verificarToken(token, password, ahora())) {
          // Si no se pudo anotar como cerrada, se avisa: la cookie copiada seguiría sirviendo.
          try { await sesiones.cerrar(huella(token), auth.expiraDe(token)); }
          catch (e) {
            console.error('admin logout:', e && e.message);
            return res.status(500).json({ error: 'No se pudo cerrar la sesión en el servidor. Intenta de nuevo.' });
          }
        }
        // La cookie se borra solo si el cierre quedó anotado, para poder reintentar.
        res.setHeader('Set-Cookie', auth.cookieBorrada());
        return res.status(200).json({ ok: true });
      }
      if (body.accion === 'login') {
        const ip = ipDe(req);
        if (fallos.bloqueado(ip)) {
          res.setHeader('Retry-After', String(VENTANA_LOGIN_MS / 1000));
          return res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos.' });
        }
        if (!auth.passwordCorrecta(body.password, password)) {
          fallos.contar(ip);
          if (espera) await new Promise((r) => setTimeout(r, espera));
          return res.status(401).json({ error: 'Contraseña incorrecta' });
        }
        res.setHeader('Set-Cookie', auth.cookieSesion(auth.crearToken(password)));
        return res.status(200).json({ ok: true });
      }
      return res.status(400).json({ error: 'Acción desconocida' });
    }

    if (req.method !== 'GET') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Método no permitido' }); }
    const token = auth.leerCookie(req);
    if (!auth.verificarToken(token, password, ahora())) return res.status(401).json({ error: 'Sin sesión' });
    try {
      if (await sesiones.estaCerrada(huella(token))) return res.status(401).json({ error: 'Sin sesión' });
    } catch (e) {
      console.error('admin sesión:', e && e.message);
      return res.status(500).json({ error: 'No se pudo revisar la sesión' });
    }
    if (q.vista === 'sesion') return res.status(200).json({ ok: true });

    try {
      if (q.vista === 'conversaciones') {
        if (q.despues !== undefined && !(typeof q.despues === 'string' && ENTERO.test(q.despues))) return res.status(400).json({ error: 'Número inválido' });
        await asegurarEsquema();
        const filas = q.despues !== undefined
          ? await db().query('select id, created_at, sesion_id, demo, rol, mensaje from conversaciones where id > $1 order by id asc limit 500', [q.despues])
          : await db().query('select id, created_at, sesion_id, demo, rol, mensaje from conversaciones order by id desc limit $1', [500]);
        return res.status(200).json({ filas });
      }

      if (q.vista === 'contexto') {
        if (typeof q.sesion !== 'string' || !UUID.test(q.sesion)) return res.status(400).json({ error: 'Sesión inválida' });
        await asegurarEsquema();
        const pedidos = await db().query('select * from pedidos where sesion_id = $1 order by created_at', [q.sesion]);
        const items = pedidos.length
          ? await db().query('select * from pedido_items where pedido_id = any($1::bigint[]) order by id', [pedidos.map((p) => p.id)])
          : [];
        const reservaciones = await db().query('select * from reservaciones where sesion_id = $1 order by created_at', [q.sesion]);
        for (const p of pedidos) p.pedido_items = items.filter((i) => String(i.pedido_id) === String(p.id));
        return res.status(200).json({ pedidos, reservaciones });
      }
    } catch (e) {
      console.error('admin:', e && e.message);
      return res.status(500).json({ error: 'No se pudo leer la base' });
    }
    return res.status(400).json({ error: 'Vista desconocida' });
  };
}

let real = null;
async function handler(req, res) {
  if (!real) {
    const db = require('./_lib/db.js');
    const sql = () => db.getSql();
    real = crearHandler({ sql, asegurarEsquema: db.asegurarEsquema, password: process.env.ADMIN_PASSWORD || '',
      sesiones: sesionesNeon(sql, db.asegurarEsquema) });
  }
  return real(req, res);
}
handler.crearHandler = crearHandler;
handler.INTENTOS_LOGIN = INTENTOS_LOGIN;
handler.VENTANA_LOGIN_MS = VENTANA_LOGIN_MS;
module.exports = handler;
