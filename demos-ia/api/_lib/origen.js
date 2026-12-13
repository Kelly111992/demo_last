// De qué sitios aceptan peticiones las funciones: el portafolio, las vistas
// previas de esta cuenta de Vercel y localhost (para probar en la compu).
const ORIGENES = [
  /^https:\/\/demos-claveai\.vercel\.app$/,
  /^https:\/\/democlient-[a-z0-9-]+-kellys-projects-00accd94\.vercel\.app$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
const esOrigenNuestro = (origin) => typeof origin === 'string' && ORIGENES.some((r) => r.test(origin));
// /api/registro acepta peticiones sin Origin; /api/chat no.
const origenPermitido = (origin) => !origin || esOrigenNuestro(origin);

module.exports = { ORIGENES, esOrigenNuestro, origenPermitido };
