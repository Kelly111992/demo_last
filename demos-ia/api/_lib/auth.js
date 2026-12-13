// Sesión del panel /admin: una contraseña guardada en Vercel (ADMIN_PASSWORD)
// y una cookie firmada que dura 12 horas. Cambiar la contraseña cierra todas las sesiones.
const crypto = require('crypto');

const DURACION_MS = 12 * 60 * 60 * 1000;
const COOKIE = 'clave_admin';

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();

function passwordCorrecta(intento, esperada) {
  if (typeof esperada !== 'string' || esperada.length === 0) return false;
  if (typeof intento !== 'string' || intento.length === 0) return false;
  return crypto.timingSafeEqual(sha(intento), sha(esperada));
}

function firma(exp, secreto) {
  return crypto.createHmac('sha256', sha('clave-admin:' + secreto)).update(String(exp)).digest('base64url');
}

function crearToken(secreto, ahora = Date.now()) {
  const exp = ahora + DURACION_MS;
  return `${exp}.${firma(exp, secreto)}`;
}

function verificarToken(token, secreto, ahora = Date.now()) {
  if (typeof token !== 'string' || typeof secreto !== 'string' || !secreto) return false;
  const [exp, f] = token.split('.');
  if (!/^\d+$/.test(exp || '') || !f) return false;
  if (Number(exp) <= ahora) return false;
  const esperada = Buffer.from(firma(exp, secreto));
  const recibida = Buffer.from(f);
  return esperada.length === recibida.length && crypto.timingSafeEqual(esperada, recibida);
}

// Cuándo vence un token (milisegundos), o null si no tiene la forma esperada.
function expiraDe(token) {
  const exp = typeof token === 'string' ? token.split('.')[0] : '';
  return /^\d+$/.test(exp) ? Number(exp) : null;
}

function leerCookie(req) {
  const raw = (req.headers && req.headers.cookie) || '';
  for (const parte of raw.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === COOKIE) return v.join('=');
  }
  return '';
}

const cookieSesion = (token) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${DURACION_MS / 1000}`;
const cookieBorrada = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

module.exports = { passwordCorrecta, crearToken, verificarToken, expiraDe, leerCookie, cookieSesion, cookieBorrada };
