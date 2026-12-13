import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { validarRegistro } = require("../demos-ia/api/_lib/registro.js");
const { crearHandler } = require("../demos-ia/api/registro.js");

const SES = "3f1c2b8e-6a8d-4c2e-9f1a-2b3c4d5e6f70";

// ── Validación ─────────────────────────────────────────────
test("acepta un mensaje válido del usuario", () => {
  const r = validarRegistro({ tipo: "mensaje", sesion_id: SES, demo: "restaurante", rol: "user", mensaje: "Hola" });
  assert.equal(r.error, undefined);
  assert.equal(r.tipo, "mensaje");
  assert.deepEqual(r.datos, { sesion_id: SES, demo: "restaurante", rol: "user", mensaje: "Hola" });
});

test("rechaza una sesión que no es uuid", () => {
  assert.ok(validarRegistro({ tipo: "mensaje", sesion_id: "abc", demo: "restaurante", rol: "user", mensaje: "x" }).error);
});

test("rechaza una demo que no existe", () => {
  assert.ok(validarRegistro({ tipo: "mensaje", sesion_id: SES, demo: "casino", rol: "user", mensaje: "x" }).error);
});

test("rechaza un rol distinto de user o assistant", () => {
  assert.ok(validarRegistro({ tipo: "mensaje", sesion_id: SES, demo: "restaurante", rol: "system", mensaje: "x" }).error);
});

test("rechaza mensajes vacíos o de más de 4000 caracteres", () => {
  assert.ok(validarRegistro({ tipo: "mensaje", sesion_id: SES, demo: "restaurante", rol: "user", mensaje: "  " }).error);
  assert.ok(validarRegistro({ tipo: "mensaje", sesion_id: SES, demo: "restaurante", rol: "user", mensaje: "a".repeat(4001) }).error);
});

test("acepta un pedido con sus platillos", () => {
  const r = validarRegistro({ tipo: "pedido", sesion_id: SES, numero: "1042", tipo_pedido: "llevar", direccion: null, total: 275,
    items: [{ item_id: "t1", nombre: "Orden de tacos", precio: 95, cantidad: 2, notas: "salsa roja" }, { item_id: "m1", nombre: "Michelada", precio: 85, cantidad: 1 }] });
  assert.equal(r.error, undefined);
  assert.equal(r.datos.items.length, 2);
  assert.equal(r.datos.total, 275);
  assert.equal(r.datos.items[1].notas, null);
});

test("rechaza pedidos sin platillos, con total negativo o con más de 50 platillos", () => {
  const base = { tipo: "pedido", sesion_id: SES, numero: "1", tipo_pedido: "mesa", total: 10 };
  assert.ok(validarRegistro({ ...base, items: [] }).error);
  assert.ok(validarRegistro({ ...base, total: -1, items: [{ item_id: "a", nombre: "A", precio: 1, cantidad: 1 }] }).error);
  assert.ok(validarRegistro({ ...base, items: Array.from({ length: 51 }, () => ({ item_id: "a", nombre: "A", precio: 1, cantidad: 1 })) }).error);
});

test("acepta una reservación y rechaza personas fuera de 1 a 50", () => {
  const ok = validarRegistro({ tipo: "reservacion", sesion_id: SES, folio: "R-88", personas: 4, fecha: "viernes", hora: "20:00", ocasion: "cumpleaños" });
  assert.equal(ok.error, undefined);
  assert.equal(ok.datos.personas, 4);
  assert.ok(validarRegistro({ tipo: "reservacion", sesion_id: SES, folio: "R", personas: 0, fecha: "x", hora: "y" }).error);
  assert.ok(validarRegistro({ tipo: "reservacion", sesion_id: SES, folio: "R", personas: 51, fecha: "x", hora: "y" }).error);
});

test("rechaza un tipo desconocido o un cuerpo que no es objeto", () => {
  assert.ok(validarRegistro({ tipo: "borrar", sesion_id: SES }).error);
  assert.ok(validarRegistro(null).error);
  assert.ok(validarRegistro("hola").error);
});

// ── Función /api/registro ──────────────────────────────────
function fakeRes() {
  return { statusCode: 200, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    end() { return this; } };
}
function fakeSql(filasPorConsulta = []) {
  const llamadas = [];
  const sql = { query: async (q, p) => { llamadas.push({ q, p }); return filasPorConsulta.shift() || []; } };
  return { sql, llamadas };
}

test("guarda un mensaje con una consulta parametrizada", async () => {
  const { sql, llamadas } = fakeSql();
  const h = crearHandler({ sql, asegurarEsquema: async () => {} });
  const res = fakeRes();
  await h({ method: "POST", headers: { origin: "https://demos-claveai.vercel.app" }, body: { tipo: "mensaje", sesion_id: SES, demo: "restaurante", rol: "user", mensaje: "Hola'); drop table x;--" } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(llamadas.length, 1);
  assert.match(llamadas[0].q, /insert into conversaciones/i);
  assert.ok(llamadas[0].p.includes("Hola'); drop table x;--"));
  assert.doesNotMatch(llamadas[0].q, /drop table/i);
});

test("guarda el pedido y sus platillos en una sola consulta (todo o nada)", async () => {
  const { sql, llamadas } = fakeSql();
  const h = crearHandler({ sql, asegurarEsquema: async () => {} });
  const res = fakeRes();
  await h({ method: "POST", headers: { origin: "https://demos-claveai.vercel.app" }, body: { tipo: "pedido", sesion_id: SES, numero: "1", tipo_pedido: "llevar", total: 95,
    items: [{ item_id: "t1", nombre: "Tacos", precio: 95, cantidad: 1 }] } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(llamadas.length, 1);
  assert.match(llamadas[0].q, /insert into pedidos/i);
  assert.match(llamadas[0].q, /insert into pedido_items/i);
  assert.ok(llamadas[0].p.some(x => typeof x === "string" && x.includes("Tacos")));
});

test("responde 400 si los datos no pasan la revisión y no toca la base", async () => {
  const { sql, llamadas } = fakeSql();
  const res = fakeRes();
  await crearHandler({ sql, asegurarEsquema: async () => {} })({ method: "POST", headers: { origin: "https://demos-claveai.vercel.app" }, body: { tipo: "mensaje" } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(llamadas.length, 0);
});

test("solo acepta POST", async () => {
  const res = fakeRes();
  await crearHandler({ sql: fakeSql().sql, asegurarEsquema: async () => {} })({ method: "GET", headers: {} }, res);
  assert.equal(res.statusCode, 405);
});

test("rechaza peticiones que vienen de otro sitio", async () => {
  const { sql, llamadas } = fakeSql();
  const res = fakeRes();
  await crearHandler({ sql, asegurarEsquema: async () => {} })({ method: "POST", headers: { origin: "https://ataque.example" },
    body: { tipo: "mensaje", sesion_id: SES, demo: "restaurante", rol: "user", mensaje: "x" } }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(llamadas.length, 0);
});

test("acepta el origen del portafolio y localhost", async () => {
  for (const origin of ["https://demos-claveai.vercel.app", "http://localhost:3000", "http://127.0.0.1:4410"]) {
    const res = fakeRes();
    await crearHandler({ sql: fakeSql().sql, asegurarEsquema: async () => {} })({ method: "POST", headers: { origin },
      body: { tipo: "mensaje", sesion_id: SES, demo: "restaurante", rol: "user", mensaje: "x" } }, res);
    assert.equal(res.statusCode, 201, origin);
  }
});

test("si la base falla responde 500 sin mostrar el error interno", async () => {
  const sql = { query: async () => { throw new Error("password authentication failed for user neondb_owner"); } };
  const res = fakeRes();
  await crearHandler({ sql, asegurarEsquema: async () => {} })({ method: "POST", headers: { origin: "https://demos-claveai.vercel.app" },
    body: { tipo: "mensaje", sesion_id: SES, demo: "restaurante", rol: "user", mensaje: "x" } }, res);
  assert.equal(res.statusCode, 500);
  assert.doesNotMatch(JSON.stringify(res.body), /password|neondb/);
});

test("acepta las vistas previas de la cuenta y rechaza proyectos ajenos con nombre parecido", async () => {
  const casos = [
    ["https://democlient-i65lkjt4d-kellys-projects-00accd94.vercel.app", 201],
    ["https://democlient-git-rediseno-hallmark-kellys-projects-00accd94.vercel.app", 201],
    ["https://democlient-malo.vercel.app", 403],
    ["https://democlient-x-otra-cuenta.vercel.app", 403],
  ];
  for (const [origin, esperado] of casos) {
    const res = fakeRes();
    await crearHandler({ sql: fakeSql().sql, asegurarEsquema: async () => {} })({ method: "POST", headers: { origin },
      body: { tipo: "mensaje", sesion_id: SES, demo: "restaurante", rol: "user", mensaje: "x" } }, res);
    assert.equal(res.statusCode, esperado, origin);
  }
});
