// Freno por conexión: cuenta cuántas veces llega una misma clave (la IP) dentro
// de una ventana de tiempo y dice cuándo ya se pasó. Vive en la memoria de cada
// instancia de Vercel: frena el abuso común, no a un ataque repartido en muchas IPs
// (cada instancia cuenta aparte y se reinicia al arrancar).

const MAX_CLAVES = 10_000;

function crearFreno({ limite, ventanaMs, ahora = Date.now }) {
  const ventanas = new Map(); // clave → { inicio, cuenta }

  // Quita las ventanas vencidas; si aun así hay demasiadas, suelta las más viejas.
  function limpiar(t) {
    if (ventanas.size <= MAX_CLAVES / 2) return;
    for (const [k, v] of ventanas) if (t - v.inicio >= ventanaMs) ventanas.delete(k);
    for (const k of ventanas.keys()) {
      if (ventanas.size < MAX_CLAVES) break;
      ventanas.delete(k);
    }
  }

  function vigente(clave, t) {
    const v = ventanas.get(clave);
    return v && t - v.inicio < ventanaMs ? v : null;
  }

  // Suma un intento a la clave.
  function contar(clave) {
    const t = ahora();
    const v = vigente(clave, t);
    if (v) { v.cuenta++; return; }
    limpiar(t);
    ventanas.set(clave, { inicio: t, cuenta: 1 });
  }

  // ¿Ya llegó al límite? Solo pregunta, sin contar.
  function bloqueado(clave) {
    const v = vigente(clave, ahora());
    return !!v && v.cuenta >= limite;
  }

  // Cuenta este intento y dice si se pasó del límite (los frenados no suman).
  function frenado(clave) {
    if (bloqueado(clave)) return true;
    contar(clave);
    return false;
  }

  return { frenado, bloqueado, contar, tamano: () => ventanas.size };
}

// En Vercel, x-forwarded-for lo pone la plataforma con la IP real del visitante.
function ipDe(req) {
  const h = (req && req.headers) || {};
  return String(h['x-forwarded-for'] || h['x-real-ip'] || '').split(',')[0].trim() || 'sin-ip';
}

module.exports = { crearFreno, ipDe };
