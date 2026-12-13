// Freno por conexión: cuenta cuántas veces llega una misma clave (la IP) dentro
// de una ventana de tiempo y dice cuándo ya se pasó. Vive en la memoria de cada
// instancia de Vercel: frena el abuso común, no a un ataque repartido en muchas IPs.

function crearFreno({ limite, ventanaMs, ahora = Date.now }) {
  const ventanas = new Map(); // clave → { inicio, cuenta }

  function limpiar(t) {
    if (ventanas.size > 5_000) for (const [k, v] of ventanas) if (t - v.inicio >= ventanaMs) ventanas.delete(k);
  }

  // Cuenta un intento y dice si ya se pasó del límite.
  function frenado(clave) {
    const t = ahora();
    const v = ventanas.get(clave);
    limpiar(t);
    if (!v || t - v.inicio >= ventanaMs) { ventanas.set(clave, { inicio: t, cuenta: 1 }); return false; }
    if (v.cuenta >= limite) return true;
    v.cuenta++;
    return false;
  }

  // Solo pregunta, sin contar (para el login: se cuentan los fallos, no cada intento).
  function bloqueado(clave) {
    const v = ventanas.get(clave);
    return !!v && ahora() - v.inicio < ventanaMs && v.cuenta >= limite;
  }

  function contar(clave) {
    const t = ahora();
    const v = ventanas.get(clave);
    limpiar(t);
    if (!v || t - v.inicio >= ventanaMs) ventanas.set(clave, { inicio: t, cuenta: 1 });
    else v.cuenta++;
  }

  return { frenado, bloqueado, contar };
}

// En Vercel, x-forwarded-for lo pone la plataforma con la IP real del visitante.
function ipDe(req) {
  const h = (req && req.headers) || {};
  return String(h['x-forwarded-for'] || h['x-real-ip'] || '').split(',')[0].trim() || 'sin-ip';
}

module.exports = { crearFreno, ipDe };
