// /api/admin — login del panel y lectura de lo que guardaron las demos.
//   POST {accion:'login', password}  → cookie de sesión
//   POST {accion:'logout'}           → borra la cookie
//   GET ?vista=sesion                → 200 si hay sesión
//   GET ?vista=conversaciones[&desde=fecha ISO]
//   GET ?vista=contexto&sesion=<uuid> → pedidos (con platillos) y reservaciones
const auth = require('./_lib/auth.js');
const { UUID } = require('./_lib/registro.js');
const { origenPermitido, leerCuerpo } = require('./_lib/db.js');

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

function crearHandler({ sql, asegurarEsquema, password }) {
  const db = () => (typeof sql === 'function' && !sql.query ? sql() : sql);

  return async function admin(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const q = req.query || {};

    if (req.method === 'POST') {
      if (!origenPermitido(req.headers && req.headers.origin)) return res.status(403).json({ error: 'Origen no permitido' });
      const body = leerCuerpo(req) || {};
      if (body.accion === 'logout') { res.setHeader('Set-Cookie', auth.cookieBorrada()); return res.status(200).json({ ok: true }); }
      if (body.accion === 'login') {
        if (!auth.passwordCorrecta(body.password, password)) {
          await new Promise((r) => setTimeout(r, 400));
          return res.status(401).json({ error: 'Contraseña incorrecta' });
        }
        res.setHeader('Set-Cookie', auth.cookieSesion(auth.crearToken(password)));
        return res.status(200).json({ ok: true });
      }
      return res.status(400).json({ error: 'Acción desconocida' });
    }

    if (req.method !== 'GET') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Método no permitido' }); }
    if (!auth.verificarToken(auth.leerCookie(req), password)) return res.status(401).json({ error: 'Sin sesión' });
    if (q.vista === 'sesion') return res.status(200).json({ ok: true });

    try {
      if (q.vista === 'conversaciones') {
        if (q.desde !== undefined && !(typeof q.desde === 'string' && FECHA_ISO.test(q.desde))) return res.status(400).json({ error: 'Fecha inválida' });
        await asegurarEsquema();
        const filas = q.desde
          ? await db().query('select id, created_at, sesion_id, demo, rol, mensaje from conversaciones where created_at > $1 order by created_at asc limit 500', [q.desde])
          : await db().query('select id, created_at, sesion_id, demo, rol, mensaje from conversaciones order by created_at desc limit $1', [500]);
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
    real = crearHandler({ sql: () => db.getSql(), asegurarEsquema: db.asegurarEsquema, password: process.env.ADMIN_PASSWORD || '' });
  }
  return real(req, res);
}
handler.crearHandler = crearHandler;
module.exports = handler;
