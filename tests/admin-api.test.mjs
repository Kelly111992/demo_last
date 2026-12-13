import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { crearToken, verificarToken, passwordCorrecta } = require("../demos-ia/api/_lib/auth.js");
const { crearHandler } = require("../demos-ia/api/admin.js");

const PASS = "una-contraseña-larga-de-prueba";
const SES = "3f1c2b8e-6a8d-4c2e-9f1a-2b3c4d5e6f70";

function fakeRes() {
  return { statusCode: 200, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    end() { return this; } };
}
function fakeSql(filas = []) {
  const llamadas = [];
  return { llamadas, sql: { query: async (q, p) => { llamadas.push({ q, p }); return filas.shift() || []; } } };
}
const h = (sql) => crearHandler({ sql, asegurarEsquema: async () => {}, password: PASS });

test("la contraseña correcta pasa y una distinta no", () => {
  assert.equal(passwordCorrecta(PASS, PASS), true);
  assert.equal(passwordCorrecta("otra", PASS), false);
  assert.equal(passwordCorrecta("", PASS), false);
});

test("sin contraseña configurada nadie entra", () => {
  assert.equal(passwordCorrecta("", ""), false);
  assert.equal(passwordCorrecta("x", undefined), false);
});

test("el token sirve 12 horas y no se puede alterar", () => {
  const ahora = 1_800_000_000_000;
  const t = crearToken(PASS, ahora);
  assert.equal(verificarToken(t, PASS, ahora + 1000), true);
  assert.equal(verificarToken(t, PASS, ahora + 13 * 3600 * 1000), false);
  assert.equal(verificarToken(t, "otra-clave", ahora), false);
  const [exp, firma] = t.split(".");
  assert.equal(verificarToken(`${Number(exp) + 999999}.${firma}`, PASS, ahora), false);
  assert.equal(verificarToken("basura", PASS, ahora), false);
});

test("login correcto deja una cookie HttpOnly y Secure", async () => {
  const res = fakeRes();
  await h(fakeSql().sql)({ method: "POST", headers: { origin: "https://demos-claveai.vercel.app" }, query: {}, body: { accion: "login", password: PASS } }, res);
  assert.equal(res.statusCode, 200);
  const c = res.headers["set-cookie"];
  assert.match(c, /^clave_admin=/);
  assert.match(c, /HttpOnly/);
  assert.match(c, /Secure/);
  assert.match(c, /SameSite=Strict/);
});

test("login incorrecto responde 401 sin cookie", async () => {
  const res = fakeRes();
  await h(fakeSql().sql)({ method: "POST", headers: { origin: "https://demos-claveai.vercel.app" }, query: {}, body: { accion: "login", password: "nop" } }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(res.headers["set-cookie"], undefined);
});

test("sin cookie válida no entrega conversaciones", async () => {
  const { sql, llamadas } = fakeSql();
  const res = fakeRes();
  await h(sql)({ method: "GET", headers: {}, query: { vista: "conversaciones" } }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(llamadas.length, 0);
});

test("con cookie válida entrega las conversaciones", async () => {
  const cookie = `clave_admin=${crearToken(PASS, Date.now())}`;
  const { sql, llamadas } = fakeSql([[{ id: 1, sesion_id: SES, demo: "restaurante", rol: "user", mensaje: "hola", created_at: "2026-12-13T10:00:00Z" }]]);
  const res = fakeRes();
  await h(sql)({ method: "GET", headers: { cookie }, query: { vista: "conversaciones" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.filas.length, 1);
  assert.match(llamadas[0].q, /from conversaciones/i);
});

test("'despues' pide solo los mensajes con número mayor, con parámetro", async () => {
  const cookie = `clave_admin=${crearToken(PASS, Date.now())}`;
  const { sql, llamadas } = fakeSql();
  await h(sql)({ method: "GET", headers: { cookie }, query: { vista: "conversaciones", despues: "42" } }, fakeRes());
  assert.match(llamadas[0].q, /id > \$1/i);
  assert.match(llamadas[0].q, /order by id asc/i);
  assert.equal(llamadas[0].p[0], "42");
});

test("'despues' que no es un número entero responde 400", async () => {
  const cookie = `clave_admin=${crearToken(PASS, Date.now())}`;
  for (const despues of ["'; drop", "1.5", "-3", ""]) {
    const res = fakeRes();
    await h(fakeSql().sql)({ method: "GET", headers: { cookie }, query: { vista: "conversaciones", despues } }, res);
    assert.equal(res.statusCode, 400, despues);
  }
});

test("el contexto de una sesión trae pedidos con platillos y reservaciones", async () => {
  const cookie = `clave_admin=${crearToken(PASS, Date.now())}`;
  const { sql, llamadas } = fakeSql([
    [{ id: 7, numero: "1", tipo: "llevar", total: "95.00" }],
    [{ pedido_id: 7, nombre: "Tacos", cantidad: 1, precio: "95.00" }],
    [{ folio: "R-1", personas: 2 }],
  ]);
  const res = fakeRes();
  await h(sql)({ method: "GET", headers: { cookie }, query: { vista: "contexto", sesion: SES } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.pedidos[0].pedido_items.length, 1);
  assert.equal(res.body.reservaciones.length, 1);
  assert.ok(llamadas.every(l => l.p && l.p.length));
});

test("el contexto rechaza una sesión que no es uuid", async () => {
  const cookie = `clave_admin=${crearToken(PASS, Date.now())}`;
  const res = fakeRes();
  await h(fakeSql().sql)({ method: "GET", headers: { cookie }, query: { vista: "contexto", sesion: "1 or 1=1" } }, res);
  assert.equal(res.statusCode, 400);
});

test("logout borra la cookie", async () => {
  const res = fakeRes();
  await h(fakeSql().sql)({ method: "POST", headers: { origin: "https://demos-claveai.vercel.app" }, query: {}, body: { accion: "logout" } }, res);
  assert.match(res.headers["set-cookie"], /Max-Age=0/);
});
