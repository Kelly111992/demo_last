// Arreglos de seguridad del 13-dic-2026: cada prueba describe un hueco que existía.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { crearToken } = require("../demos-ia/api/_lib/auth.js");
const admin = require("../demos-ia/api/admin.js");
const registro = require("../demos-ia/api/registro.js");
const { crearFreno } = require("../demos-ia/api/_lib/freno.js");

const PASS = "una-contraseña-larga-de-prueba";
const SES = "3f1c2b8e-6a8d-4c2e-9f1a-2b3c4d5e6f70";
const NUESTRO = "https://demos-claveai.vercel.app";

function fakeRes() {
  return { statusCode: 200, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    end() { return this; } };
}
const sqlVacio = () => ({ query: async () => [] });
const msg = { tipo: "mensaje", sesion_id: SES, demo: "restaurante", rol: "user", mensaje: "Hola" };

// ── 1. /api/registro ya no acepta peticiones sin Origin (curl, scripts) ──
test("registro: sin Origin responde 403 y no guarda", async () => {
  const llamadas = [];
  const res = fakeRes();
  await registro.crearHandler({ sql: { query: async (q) => { llamadas.push(q); return []; } }, asegurarEsquema: async () => {} })(
    { method: "POST", headers: {}, body: msg }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(llamadas.length, 0);
});

test("registro: desde el portafolio sigue guardando", async () => {
  const res = fakeRes();
  await registro.crearHandler({ sql: sqlVacio(), asegurarEsquema: async () => {} })(
    { method: "POST", headers: { origin: NUESTRO }, body: msg }, res);
  assert.equal(res.statusCode, 201);
});

// ── 2. /api/registro frena a quien manda demasiado desde una conexión ──
test("registro: pasado el límite por minuto responde 429 y no guarda", async () => {
  let t = 1_000_000;
  const llamadas = [];
  const h = registro.crearHandler({ sql: { query: async (q) => { llamadas.push(q); return []; } }, asegurarEsquema: async () => {}, ahora: () => t });
  const req = () => ({ method: "POST", headers: { origin: NUESTRO, "x-forwarded-for": "9.9.9.9" }, body: msg });
  for (let i = 0; i < registro.POR_MINUTO; i++) { const r = fakeRes(); await h(req(), r); assert.equal(r.statusCode, 201, `mensaje ${i}`); }
  const r = fakeRes();
  await h(req(), r);
  assert.equal(r.statusCode, 429);
  assert.equal(llamadas.length, registro.POR_MINUTO);
  // otra conexión no se ve afectada, y al minuto se libera
  const otra = fakeRes();
  await h({ ...req(), headers: { origin: NUESTRO, "x-forwarded-for": "8.8.8.8" } }, otra);
  assert.equal(otra.statusCode, 201);
  t += 60_000;
  const despues = fakeRes();
  await h(req(), despues);
  assert.equal(despues.statusCode, 201);
});

// ── 3. Login del panel: solo desde el portafolio y con freno a intentos fallidos ──
const hAdmin = (extra = {}) => admin.crearHandler({ sql: sqlVacio(), asegurarEsquema: async () => {}, password: PASS, espera: 0, ...extra });
const login = (password, ip = "7.7.7.7", origin = NUESTRO) =>
  ({ method: "POST", headers: { origin, "x-forwarded-for": ip }, query: {}, body: { accion: "login", password } });

test("admin: login sin Origin responde 403", async () => {
  const res = fakeRes();
  await hAdmin()({ method: "POST", headers: {}, query: {}, body: { accion: "login", password: PASS } }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.headers["set-cookie"], undefined);
});

test("admin: tras varios intentos fallidos bloquea esa conexión aunque luego acierte", async () => {
  let t = 5_000_000;
  const h = hAdmin({ ahora: () => t });
  for (let i = 0; i < admin.INTENTOS_LOGIN; i++) { const r = fakeRes(); await h(login("mala"), r); assert.equal(r.statusCode, 401); }
  const bloqueado = fakeRes();
  await h(login(PASS), bloqueado);
  assert.equal(bloqueado.statusCode, 429);
  assert.equal(bloqueado.headers["set-cookie"], undefined);
  // otra conexión sí puede entrar
  const otra = fakeRes();
  await h(login(PASS, "6.6.6.6"), otra);
  assert.equal(otra.statusCode, 200);
  // pasado el tiempo de bloqueo vuelve a poder
  t += admin.VENTANA_LOGIN_MS;
  const luego = fakeRes();
  await h(login(PASS), luego);
  assert.equal(luego.statusCode, 200);
});

// ── 4. Salir del panel invalida la sesión de verdad ──
test("admin: después de salir, la misma cookie ya no abre el panel", async () => {
  const cerradas = new Set();
  const sesiones = { cerrar: async (f) => { cerradas.add(f); }, estaCerrada: async (f) => cerradas.has(f) };
  const h = hAdmin({ sesiones });
  const cookie = `clave_admin=${crearToken(PASS, Date.now())}`;
  const antes = fakeRes();
  await h({ method: "GET", headers: { cookie }, query: { vista: "sesion" } }, antes);
  assert.equal(antes.statusCode, 200);
  const salir = fakeRes();
  await h({ method: "POST", headers: { origin: NUESTRO, cookie }, query: {}, body: { accion: "logout" } }, salir);
  assert.match(salir.headers["set-cookie"], /Max-Age=0/);
  const despues = fakeRes();
  await h({ method: "GET", headers: { cookie }, query: { vista: "sesion" } }, despues);
  assert.equal(despues.statusCode, 401);
});

test("admin: la tabla de sesiones cerradas existe en el esquema", () => {
  const { ESQUEMA } = require("../demos-ia/api/_lib/db.js");
  assert.ok(ESQUEMA.some((q) => /create table if not exists admin_sesiones_cerradas/i.test(q)));
});

// ── 5. El código de las funciones y del servidor local no se sirve como archivo ──
test("vercel.json devuelve 404 para api/_lib, api/*.js y server antes de servir estáticos", () => {
  const { routes } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const catchAll = routes.findIndex((r) => r.src === "/(.*)");
  const bloqueos = routes.slice(0, catchAll).filter((r) => r.status === 404);
  const bloqueada = (ruta) => bloqueos.some((r) => new RegExp(`^${r.src}$`).test(ruta));
  for (const ruta of ["/api/_lib/auth.js", "/api/_lib/db.js", "/api/registro.js", "/api/admin.js", "/api/chat.js", "/server/server.js", "/demos-ia/api/_lib/auth.js"]) {
    assert.ok(bloqueada(ruta), ruta);
  }
  for (const ruta of ["/assets/mesaia.js", "/admin/index.html", "/demos/restaurante/index.html"]) {
    assert.ok(!bloqueada(ruta), ruta);
  }
  // las tres funciones siguen respondiendo
  for (const f of ["/api/chat", "/api/admin", "/api/registro"]) {
    const i = routes.findIndex((r) => r.src === f);
    assert.ok(i >= 0 && !bloqueada(f), f);
  }
});

// ── Freno reutilizable ──
test("freno: cuenta por clave y se reinicia al pasar la ventana", () => {
  let t = 0;
  const f = crearFreno({ limite: 2, ventanaMs: 1000, ahora: () => t });
  assert.equal(f.frenado("a"), false);
  assert.equal(f.frenado("a"), false);
  assert.equal(f.frenado("a"), true);
  assert.equal(f.frenado("b"), false);
  t = 1000;
  assert.equal(f.frenado("a"), false);
});

// ── Hallazgos de /code-review (13-dic) ──
test("admin: si no se puede cerrar la sesión en la base, salir responde 500 (no finge que cerró)", async () => {
  const sesiones = { cerrar: async () => { throw new Error("neon caído"); }, estaCerrada: async () => false };
  const cookie = `clave_admin=${crearToken(PASS, Date.now())}`;
  const res = fakeRes();
  await hAdmin({ sesiones })({ method: "POST", headers: { origin: NUESTRO, cookie }, query: {}, body: { accion: "logout" } }, res);
  assert.equal(res.statusCode, 500);
});

test("vercel.json: los archivos estáticos no incluyen api/ ni server/", () => {
  const { builds } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const estaticos = builds.filter((b) => b.use === "@vercel/static").map((b) => b.src);
  assert.ok(estaticos.length > 0);
  for (const src of estaticos) {
    assert.doesNotMatch(src, /^demos-ia\/\*\*/, `${src} publicaría todo demos-ia`);
    assert.doesNotMatch(src, /api|server/, src);
  }
  for (const carpeta of ["admin", "assets", "demos", "portada", "sitios"]) {
    assert.ok(estaticos.some((s) => s.includes(carpeta)), carpeta);
  }
  assert.ok(estaticos.some((s) => s === "demos-ia/index.html"));
});

test("freno: con muchísimas conexiones distintas la memoria no crece sin límite", () => {
  const f = crearFreno({ limite: 5, ventanaMs: 60_000, ahora: () => 0 });
  for (let i = 0; i < 30_000; i++) f.frenado(`ip-${i}`);
  assert.ok(f.tamano() <= 10_000, String(f.tamano()));
});
