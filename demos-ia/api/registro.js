// POST /api/registro — las demos mandan aquí cada mensaje, pedido o reservación.
// Se revisa todo antes de guardarlo; el navegador nunca toca la base directo.
const { validarRegistro } = require('./_lib/registro.js');
const { origenPermitido, leerCuerpo } = require('./_lib/db.js');
const { crearFreno, ipDe } = require('./_lib/freno.js');

// Guardados por minuto desde una misma conexión. Una conversación rápida manda
// ~2 por mensaje (pregunta y respuesta). Umbral elegido por Claude el 13-dic-2026;
// Kelly puede ajustarlo.
const POR_MINUTO = 120;

function crearHandler({ sql, asegurarEsquema, ahora = Date.now }) {
  const freno = crearFreno({ limite: POR_MINUTO, ventanaMs: 60_000, ahora });
  return async function registro(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Método no permitido' }); }
    if (!origenPermitido(req.headers && req.headers.origin)) return res.status(403).json({ error: 'Origen no permitido' });

    const v = validarRegistro(leerCuerpo(req));
    if (v.error) return res.status(400).json({ error: v.error });
    if (freno.frenado(ipDe(req))) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({ error: 'Demasiados registros seguidos' });
    }

    try {
      const db = typeof sql === 'function' && !sql.query ? sql() : sql;
      await asegurarEsquema();
      const d = v.datos;
      if (v.tipo === 'mensaje') {
        await db.query('insert into conversaciones (sesion_id, demo, rol, mensaje) values ($1, $2, $3, $4)',
          [d.sesion_id, d.demo, d.rol, d.mensaje]);
      } else if (v.tipo === 'pedido') {
        // Una sola sentencia: se guardan el pedido y sus platillos juntos, o nada.
        await db.query(
          `with p as (
             insert into pedidos (sesion_id, numero, tipo, direccion, total) values ($1, $2, $3, $4, $5) returning id
           )
           insert into pedido_items (pedido_id, item_id, nombre, precio, cantidad, notas)
           select p.id, x.item_id, x.nombre, x.precio, x.cantidad, x.notas
           from p, jsonb_to_recordset($6::jsonb) as x(item_id text, nombre text, precio numeric, cantidad int, notas text)`,
          [d.sesion_id, d.numero, d.tipo, d.direccion, d.total, JSON.stringify(d.items)]);
      } else {
        await db.query('insert into reservaciones (sesion_id, folio, personas, fecha, hora, ocasion) values ($1, $2, $3, $4, $5, $6)',
          [d.sesion_id, d.folio, d.personas, d.fecha, d.hora, d.ocasion]);
      }
      return res.status(201).json({ ok: true });
    } catch (e) {
      console.error('registro:', e && e.message);
      return res.status(500).json({ error: 'No se pudo guardar' });
    }
  };
}

let real = null;
async function handler(req, res) {
  if (!real) {
    const db = require('./_lib/db.js');
    real = crearHandler({ sql: () => db.getSql(), asegurarEsquema: db.asegurarEsquema });
  }
  return real(req, res);
}
handler.crearHandler = crearHandler;
handler.POR_MINUTO = POR_MINUTO;
module.exports = handler;
