#!/usr/bin/env node
// test-e2e — validación determinista del pipeline notifyd → connector.
// Emite un Notify sintético directo al session bus (sin Chrome ni tabs) y
// verifica en notifyd.log que el daemon lo recibió (NOTIFY) y reenvió (POST).
//
// Uso: node test-e2e.mjs        (corre junto a notifyd.mjs / notifyd.log)
// Env: NOTIFYD_LOG=<path> para apuntar a otro log.
//
// Exit 0 = PASS. Diagnostica cada modo de falla en orden: sin bus → daemon
// caído → recibido pero no reenviado (filtros/cooldown) → connector caído.

import { readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import dbus from 'dbus-next';

const DIR = dirname(fileURLToPath(import.meta.url));
const LOG = process.env.NOTIFYD_LOG || join(DIR, 'notifyd.log');
const MARKER = `e2e-${Date.now()}`;
const TIMEOUT_MS = 15000;

function resolveBusAddress() {
  if (process.env.DBUS_SESSION_BUS_ADDRESS) return process.env.DBUS_SESSION_BUS_ADDRESS;
  const dir = join(homedir(), '.dbus', 'session-bus');
  try {
    for (const f of readdirSync(dir)) {
      const m = readFileSync(join(dir, f), 'utf8')
        .match(/DBUS_SESSION_BUS_ADDRESS='([^']+)'/);
      if (m) return m[1];
    }
  } catch {}
  // El archivo puede no existir o estar stale: autolaunch lo crea/repara.
  try {
    const mid = readFileSync('/etc/machine-id', 'utf8').trim();
    const out = execFileSync('dbus-launch', ['--autolaunch', mid, '--sh-syntax'],
      { env: { ...process.env, DISPLAY: process.env.DISPLAY || ':1' }, encoding: 'utf8' });
    const m = out.match(/DBUS_SESSION_BUS_ADDRESS='([^']+)'/);
    if (m) return m[1];
  } catch {}
  return null;
}

function logLines() {
  try { return readFileSync(LOG, 'utf8'); } catch { return ''; }
}

const fail = (msg, hint) => { console.log(`FAIL: ${msg}\n  → ${hint}`); process.exit(1); };

const addr = resolveBusAddress();
if (!addr) fail('no session bus address', '¿existe el escritorio? corré: dbus-launch --autolaunch $(cat /etc/machine-id) --sh-syntax');

const bus = dbus.sessionBus({ busAddress: addr });
let proxy;
try {
  proxy = await bus.getProxyObject('org.freedesktop.Notifications', '/org/freedesktop/Notifications');
} catch (e) {
  fail(`bus conecta pero no hay daemon: ${e.message}`, 'levantalo: bash start-notifyd.sh');
}

let id;
try {
  const iface = proxy.getInterface('org.freedesktop.Notifications');
  id = await iface.Notify('e2e-test', 0, '', MARKER, `body ${MARKER}`, [], {}, 5000);
} catch (e) {
  fail(`Notify rechazado: ${e.message}`, 'el nombre existe pero no implementa la interfaz — ¿otro servicio la tiene?');
}

const deadline = Date.now() + TIMEOUT_MS;
let arrived = false, post = null;
while (Date.now() < deadline && !(arrived && post)) {
  const txt = logLines();
  arrived ||= txt.includes(`NOTIFY`) && txt.includes(MARKER);
  const m = txt.match(new RegExp(`POST (\\d+):.*${MARKER}`));
  if (m) post = m[1];
  if (!arrived || !post) await new Promise(r => setTimeout(r, 500));
}

if (!arrived) fail(`daemon nunca logueó el Notify (id=${id})`, `¿el log es ${LOG}? NOTIFYD_LOG=<path> si vive en otro lado`);
if (!post) fail('llegó al daemon pero no se reenvió', 'revisá filters.json (¿regla de ignore?) o el cooldown — el log debería mostrar IGNORED/SUPPRESSED');
if (post !== '200') fail(`connector respondió ${post}`, '¿corre el connector en NOTIFYD_CONNECTOR (default :7780/prompt)? ¿chatId correcto?');

console.log(`PASS: Notify #${id} → daemon → POST 200 (${MARKER})`);
console.log('La pata Chrome→bus no está cubierta por este test; para validarla:');
console.log('  eval en una tab con permiso: new Notification("t",{body:"x"})');
process.exit(0);
