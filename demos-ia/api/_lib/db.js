// Conexión a Neon (la base creada desde Vercel → Storage). La cadena de conexión
// la pone Vercel en DATABASE_URL; nunca se escribe en el código.
const ESQUEMA = [
  `create table if not exists conversaciones (
     id bigserial primary key,
     created_at timestamptz not null default now(),
     sesion_id uuid not null,
     demo text not null,
     rol text not null check (rol in ('user','assistant')),
     mensaje text not null)`,
  `create index if not exists conversaciones_sesion_idx on conversaciones (sesion_id, created_at)`,
  `create index if not exists conversaciones_fecha_idx on conversaciones (created_at desc)`,
  `create table if not exists pedidos (
     id bigserial primary key,
     created_at timestamptz not null default now(),
     sesion_id uuid not null,
     numero text, tipo text, direccion text,
     total numeric(12,2) not null default 0,
     estado text not null default 'recibido')`,
  `create index if not exists pedidos_sesion_idx on pedidos (sesion_id, created_at)`,
  `create table if not exists pedido_items (
     id bigserial primary key,
     pedido_id bigint not null references pedidos(id) on delete cascade,
     item_id text, nombre text not null,
     precio numeric(12,2) not null default 0,
     cantidad int not null default 1,
     notas text)`,
  `create index if not exists pedido_items_pedido_idx on pedido_items (pedido_id)`,
  `create table if not exists reservaciones (
     id bigserial primary key,
     created_at timestamptz not null default now(),
     sesion_id uuid not null,
     folio text, personas int, fecha text, hora text, ocasion text)`,
  `create index if not exists reservaciones_sesion_idx on reservaciones (sesion_id, created_at)`,
];

let sql = null;
let esquemaListo = null;

function getSql() {
  if (sql) return sql;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error('Falta DATABASE_URL');
  const { neon } = require('@neondatabase/serverless');
  sql = neon(url);
  return sql;
}

// Crea las tablas la primera vez que arranca cada instancia (si ya existen no hace nada).
function asegurarEsquema() {
  if (!esquemaListo) {
    const s = getSql();
    esquemaListo = s.transaction(ESQUEMA.map((q) => s.query(q))).catch((e) => { esquemaListo = null; throw e; });
  }
  return esquemaListo;
}

// Acepta peticiones sin Origin (mismo sitio en algunos navegadores), del dominio del
// portafolio, de las vistas previas de Vercel del proyecto y de localhost.
const ORIGENES = [
  /^https:\/\/demos-claveai\.vercel\.app$/,
  /^https:\/\/democlient-[a-z0-9-]+-kellys-projects-00accd94\.vercel\.app$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
const origenPermitido = (origin) => !origin || ORIGENES.some((r) => r.test(origin));

function leerCuerpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return null; } }
  return null;
}

module.exports = { getSql, asegurarEsquema, origenPermitido, leerCuerpo, ESQUEMA };
