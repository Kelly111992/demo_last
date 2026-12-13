// Revisa lo que mandan las demos antes de guardarlo en la base.
// Devuelve { tipo, datos } si está bien, o { error } con la razón.

const DEMOS = ['restaurante', 'clinica', 'gimnasio', 'salon', 'inmobiliaria', 'hotel', 'taller', 'ventas'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texto(v, max, { requerido = false } = {}) {
  if (v === undefined || v === null || v === '') return requerido ? undefined : null;
  if (typeof v !== 'string' && typeof v !== 'number') return undefined;
  const s = String(v).trim();
  if (requerido && !s) return undefined;
  if (s.length > max) return undefined;
  return s || null;
}

function numero(v, min, max) {
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) return undefined;
  return n;
}

function validarRegistro(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Cuerpo inválido' };
  const { tipo } = body;
  if (typeof body.sesion_id !== 'string' || !UUID.test(body.sesion_id)) return { error: 'sesion_id inválido' };
  const sesion_id = body.sesion_id.toLowerCase();

  if (tipo === 'mensaje') {
    if (!DEMOS.includes(body.demo)) return { error: 'demo desconocida' };
    if (body.rol !== 'user' && body.rol !== 'assistant') return { error: 'rol inválido' };
    const mensaje = texto(body.mensaje, 4000, { requerido: true });
    if (!mensaje) return { error: 'mensaje vacío o demasiado largo' };
    return { tipo, datos: { sesion_id, demo: body.demo, rol: body.rol, mensaje } };
  }

  if (tipo === 'pedido') {
    const numeroPedido = texto(body.numero, 40);
    const tipoPedido = texto(body.tipo_pedido, 40);
    const direccion = texto(body.direccion, 300);
    const total = numero(body.total, 0, 1_000_000);
    if ([numeroPedido, tipoPedido, direccion, total].includes(undefined)) return { error: 'pedido inválido' };
    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) return { error: 'platillos inválidos' };
    const items = [];
    for (const i of body.items) {
      if (!i || typeof i !== 'object') return { error: 'platillo inválido' };
      const it = {
        item_id: texto(i.item_id, 60),
        nombre: texto(i.nombre, 120, { requerido: true }),
        precio: numero(i.precio, 0, 100_000),
        cantidad: numero(i.cantidad, 1, 100),
        notas: texto(i.notas, 300),
      };
      if (Object.values(it).includes(undefined) || !Number.isInteger(it.cantidad)) return { error: 'platillo inválido' };
      items.push(it);
    }
    return { tipo, datos: { sesion_id, numero: numeroPedido, tipo: tipoPedido, direccion, total, items } };
  }

  if (tipo === 'reservacion') {
    const d = {
      sesion_id,
      folio: texto(body.folio, 40),
      personas: numero(body.personas, 1, 50),
      fecha: texto(body.fecha, 60),
      hora: texto(body.hora, 40),
      ocasion: texto(body.ocasion, 120),
    };
    if (Object.values(d).includes(undefined) || !Number.isInteger(d.personas)) return { error: 'reservación inválida' };
    return { tipo, datos: d };
  }

  return { error: 'tipo desconocido' };
}

module.exports = { validarRegistro, DEMOS, UUID };
