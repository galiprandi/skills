#!/usr/bin/env node
// test-hub-dedupe — validación determinista de la ventana global de notifyd.
//
// Escenario (~45s):
//   A) nativa sintética con origin <mark>-dedupe.local + badge del mismo host
//      en la misma ventana → el badge se descarta (mejor info nativa) y sale
//      UNA línea con el texto de la nativa.
//   B) dos badges de <mark>-badge.local (sin nativa) → colapsan en UNA línea
//      con el último count.
//   Todo debe llegar en UN solo POST "N mensajes nuevos:".
//
// Uso: node test-hub-dedupe.mjs   (con notifyd vivo en el mismo bus)
// Env: NOTIFYD_LOG=<path>, HUB_URL=http://127.0.0.1:7790/badge
// OJO: el POST llega al connector real (wake de test — prefijo e2e-).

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
    const lines = readFileSync(LOG, 'utf8').split('\n');
    // Las líneas continuación (bullets del POST) no tienen timestamp:
    // hay que cortar por POSICIÓN desde la primera línea fresca, no filtrar.
    let i = lines.length;
    while (i > 0) {
      const m = lines[i - 1].match(/^\[(\S+)\]/);
      if (m && Date.parse(m[1]) < startTs - 2000) break;
      i--;
    }
    return lines.slice(i).join('\n');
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

await iface.Notify('e2e', 0, '', MARKER, `${HOST_DEDUPE}\n\nmensaje nativo`, [], {}, 5000);
await sleep(1500);
if ((await postBadge(HOST_DEDUPE, 'e2eDedupe', 4)) !== 202)
  fail('hub no respondió 202', '¿corre notifyd con hub en :7790?');
await postBadge(HOST_BADGE, 'e2eBadge', 3);
await sleep(2500);
await postBadge(HOST_BADGE, 'e2eBadge', 7);

console.log(`escenario enviado (${MARKER}); esperando flush ~${WAIT_MS / 1000}s…`);
await sleep(WAIT_MS);

const log = freshLog();
const posts = (log.match(/POST 200: Hay \d+ notificaciones? nuevas?:/g) || []).length;
const postIdx = log.indexOf('POST 200:');
const postTxt = postIdx >= 0 ? log.slice(postIdx) : '';
const hasNativeLine = postTxt.includes(`${HOST_DEDUPE}: ${MARKER}: mensaje nativo`);
const hasBadgeLine = postTxt.includes(`${HOST_BADGE}: 7 mensajes sin leer`);
const badgeDropped = !postTxt.includes('e2eDedupe') || postTxt.includes(`[${HOST_DEDUPE}]`);

const problems = [];
if (posts !== 1) problems.push(`esperaba 1 POST agrupado, hubo ${posts}`);
if (!hasNativeLine) problems.push('falta la línea nativa con texto');
if (!hasBadgeLine) problems.push('falta la línea de badge con count=7');
if (!badgeDropped) problems.push('el badge deduped apareció como línea aparte');

if (problems.length) fail(problems.join('; '), `mirá ${LOG} — líneas PENDING/POST desde el marker`);
console.log(`PASS: un solo POST agrupado (nativa con texto + badge con último count; badge deduped descartado)`);
process.exit(0);
