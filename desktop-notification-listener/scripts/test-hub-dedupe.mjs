#!/usr/bin/env node
// test-hub-dedupe — validación determinista del hub de badges de notifyd.
//
// Escenario:
//   A) nativa sintética con origin e2e-dedupe.local → luego badge del mismo
//      host: debe SUPRIMIRSE por dedupe (nativa <60s), sin POST al connector.
//   B) dos badges de e2e-badge.local (sin nativa): deben colapsar por debounce
//      30s en UN solo POST con el último count.
//
// Uso: node test-hub-dedupe.mjs   (con notifyd vivo en el mismo bus)
// Env: NOTIFYD_LOG=<path>, HUB_URL=http://127.0.0.1:7790/badge
// Dura ~50s (hay que esperar el flush del debounce).
//
// OJO: los POSTs de control llegan al connector real (wakes de test al
// operador — se identifican por el prefijo e2e-).

import { readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import dbus from 'dbus-next';

const DIR = dirname(fileURLToPath(import.meta.url));
const LOG = process.env.NOTIFYD_LOG || join(DIR, 'notifyd.log');
const HUB = process.env.HUB_URL || 'http://127.0.0.1:7790/badge';
const MARKER = `e2e-${Date.now() % 100000}`;
const HOST_DEDUPE = `${MARKER}-dedupe.local`;
const HOST_BADGE = `${MARKER}-badge.local`;
const WAIT_MS = 45000;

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
  try {
    const mid = readFileSync('/etc/machine-id', 'utf8').trim();
    const out = execFileSync('dbus-launch', ['--autolaunch', mid, '--sh-syntax'],
      { env: { ...process.env, DISPLAY: process.env.DISPLAY || ':1' }, encoding: 'utf8' });
    const m = out.match(/DBUS_SESSION_BUS_ADDRESS='([^']+)'/);
    if (m) return m[1];
  } catch {}
  return null;
}

const fail = (msg, hint) => { console.log(`FAIL: ${msg}\n  → ${hint}`); process.exit(1); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const startTs = Date.now();
const freshLog = () => {
  try {
    return readFileSync(LOG, 'utf8').split('\n').filter((l) => {
      const m = l.match(/^\[(\S+)\]/);
      return m && Date.parse(m[1]) >= startTs - 2000;
    }).join('\n');
  } catch { return ''; }
};

async function postBadge(host, name, count) {
  const res = await fetch(HUB, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ host, name, count }),
  });
  return res.status;
}

const addr = resolveBusAddress();
if (!addr) fail('no session bus address', '¿existe el escritorio?');

let iface;
try {
  const bus = dbus.sessionBus({ busAddress: addr });
  const proxy = await bus.getProxyObject('org.freedesktop.Notifications', '/org/freedesktop/Notifications');
  iface = proxy.getInterface('org.freedesktop.Notifications');
} catch (e) {
  fail(`sin daemon en el bus: ${e.message}`, 'levantalo: bash start-notifyd.sh');
}

// A) nativa → badge del mismo host debe suprimirse
await iface.Notify('e2e', 0, '', MARKER, `${HOST_DEDUPE}\n\nmensaje nativo`, [], {}, 5000);
await sleep(1500);
const s1 = await postBadge(HOST_DEDUPE, 'e2eDedupe', 4);
if (s1 !== 202) fail(`hub respondió ${s1}`, '¿corre notifyd con hub en :7790?');

// B) dos badges de otro host → un solo flush con count final
await postBadge(HOST_BADGE, 'e2eBadge', 3);
await sleep(2500);
await postBadge(HOST_BADGE, 'e2eBadge', 7);

console.log(`escenario enviado (${MARKER}); esperando flush ~${WAIT_MS / 1000}s…`);
await sleep(WAIT_MS);

const log = freshLog();
const suppressed = log.includes(`BADGE suppressed (dedupe nativa): ${HOST_DEDUPE}`);
const dedupePost = log.includes(`POST 200: [e2eDedupe]`);
const badgePosts = (log.match(new RegExp(`POST 200: \\[e2eBadge\\]`, 'g')) || []).length;
const badgeCount7 = log.includes('POST 200: [e2eBadge] 7 mensajes');
const badgeCount3 = log.includes('POST 200: [e2eBadge] 3 mensajes');

const problems = [];
if (!suppressed) problems.push('badge del host con nativa NO se suprimió');
if (dedupePost) problems.push('el badge suprimido llegó al connector');
if (badgePosts !== 1) problems.push(`esperaba 1 POST de ${HOST_BADGE}, hubo ${badgePosts}`);
if (!badgeCount7 || badgeCount3) problems.push('el flush no llevó el último count');

if (problems.length) fail(problems.join('; '), `mirá ${LOG} — líneas BADGE/POST desde el marker`);
console.log(`PASS: dedupe (badge suprimido por nativa) + debounce (2 badges → 1 POST, count=7)`);
process.exit(0);
