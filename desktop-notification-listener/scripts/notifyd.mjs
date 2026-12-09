#!/usr/bin/env node
// notifyd — implementa org.freedesktop.Notifications en el session bus y
// reenvía cada notificación de Chrome al acp-connector (POST /prompt).
// A diferencia del hook de badges: el wake trae remitente + texto, y los
// service workers emiten aunque no haya tab abierta (Chrome en background).
import { readFileSync, appendFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import dbus from 'dbus-next';

const DIR = dirname(fileURLToPath(import.meta.url));
const CONNECTOR = process.env.CONNECTOR_URL || 'http://127.0.0.1:7780/prompt';
const OPERATOR_CHAT_ID = Number(process.env.OPERATOR_CHAT_ID || 951169665);
const LOG = join(DIR, 'notifyd.log');
const MIN_REPEAT_MS = 15000;
// Hub + ventana global (Germán 2026-12-09): la extensión de badges manda
// contadores acá, las nativas entran por dbus, y TODO se acumula en un
// solo wake agrupado que sale GLOBAL_FLUSH_MS después del primer evento:
//   "Hay N notificaciones nuevas:\n• <host>: remitente: texto\n• <host>: N sin leer"
// Dedupe: en el flush, un badge se descarta si el host ya tiene nativas
// (mejor info) o si una nativa de ese host salió en los últimos
// BADGE_DEDUPE_MS (ventana anterior).
const HUB_PORT = Number(process.env.HUB_PORT || 7790);
const BADGE_DEDUPE_MS = Number(process.env.BADGE_DEDUPE_MS || 60000);
const GLOBAL_FLUSH_MS = Number(process.env.GLOBAL_FLUSH_MS || 30000);

function log(line) {
  try { appendFileSync(LOG, `[${new Date().toISOString()}] ${line}\n`); } catch {}
}

// Resuelve la address del session bus del desktop (dbus-launch la escribe
// en ~/.dbus/session-bus/<machine-id>-<display>). Fallback: env.
function resolveBusAddress() {
  if (process.env.DBUS_SESSION_BUS_ADDRESS) return process.env.DBUS_SESSION_BUS_ADDRESS;
  const dir = join(homedir(), '.dbus', 'session-bus');
  try {
    for (const f of readdirSync(dir)) {
      const txt = readFileSync(join(dir, f), 'utf8');
      const m = txt.match(/DBUS_SESSION_BUS_ADDRESS='([^']+)'/);
      if (m) return m[1];
    }
  } catch {}
  return null;
}

const { Interface } = dbus.interface;

// Filtros on-demand — ~/reactive-listener-dbus/filters.json, releído en
// cada notificación (sin restart). Formato:
//   { "ignore": [ {"app"|"summary"|"body": "<substring>"} ], "only": [...] }
// Un rule matchea si TODOS sus campos presentes matchean (substring,
// case-insensitive). "only" vacío = escucha todo; no vacío = allowlist.
const FILTERS_PATH = join(DIR, 'filters.json');

function loadFilters() {
  try { return JSON.parse(readFileSync(FILTERS_PATH, 'utf8')); }
  catch { return { ignore: [], only: [] }; }
}

const norm = (s) => String(s ?? '').toLowerCase();
function ruleMatches(rule, appName, summary, body) {
  const hay = { app: norm(appName), summary: norm(summary), body: norm(body) };
  return Object.keys(rule).every((k) => hay[k] !== undefined && hay[k].includes(norm(rule[k])));
}

function isIgnored(appName, summary, body) {
  const f = loadFilters();
  if (Array.isArray(f.only) && f.only.length > 0 &&
      !f.only.some((r) => ruleMatches(r, appName, summary, body))) return 'only';
  if ((f.ignore || []).some((r) => ruleMatches(r, appName, summary, body))) return 'ignore';
  return null;
}

let nextId = 1;
const lastSeen = new Map(); // dedupe summary+body -> ts
const lastNativeByOrigin = new Map(); // origin -> ts (dedupe contra badges)
const pendingWake = new Map(); // host -> {natives: [{summary, text}], badge: {name, count}}
let flushTimer = null;

class NotificationsIface extends Interface {
  Notify(appName, replacesId, appIcon, summary, body, actions, hints, timeout) {
    const entry = hints && hints['desktop-entry'] ? String(hints['desktop-entry'].value) : '';
    const senderPid = hints && hints['sender-pid'] ? String(hints['sender-pid'].value) : '';
    log(`NOTIFY app=${appName} entry=${entry} pid=${senderPid} | ${summary} | ${body}`);

    const ignored = isIgnored(appName, summary, body);
    if (ignored) {
      log(`IGNORED (${ignored}): ${summary}`);
    } else {
      const key = `${appName}|${summary}|${body}`;
      const prev = lastSeen.get(key) || 0;
      if (Date.now() - prev > MIN_REPEAT_MS) {
        lastSeen.set(key, Date.now());
        recordNative(appName, summary, body);
      }
    }
    if (replacesId) return replacesId;
    return nextId++;
  }
  CloseNotification(id) {}
  GetCapabilities() {
    return ['actions', 'body', 'body-markup', 'icon-static', 'persistence'];
  }
  GetServerInformation() {
    return ['reactive-notifyd', 'devin', '0.1.0', '1.2'];
  }
  NotificationClosed(id, reason) {}
  ActionInvoked(id, actionKey) {}
}
NotificationsIface.configureMembers({
  methods: {
    Notify: { inSignature: 'susssasa{sv}i', outSignature: 'u' },
    CloseNotification: { inSignature: 'u' },
    GetCapabilities: { outSignature: 'as' },
    GetServerInformation: { outSignature: 'ssss' },
  },
  signals: {
    NotificationClosed: { signature: 'uu' },
    ActionInvoked: { signature: 'us' },
  },
});

// Chrome antepone "<origin>\n\n" al body de las web notifications: lo extraigo
// para limpiar el body y usarlo como etiqueta (crudo, sin mapeo de nombres).
function splitOrigin(body) {
  const m = body.match(/^([a-z0-9.-]+\.[a-z]{2,})(\/[^\s]*)?\n\n?/i);
  return m ? { origin: m[1], body: body.slice(m[0].length) } : { origin: null, body };
}

async function postToConnector(text) {
  try {
    const res = await fetch(CONNECTOR, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, chatId: OPERATOR_CHAT_ID }),
    });
    log(`POST ${res.status}: ${text.slice(0, 500)}`);
  } catch (e) {
    log(`POST fail: ${e.message}`);
  }
}

// --- ventana global de wake ---------------------------------------------------
// Todo evento (nativa o badge) se acumula por host; 30s después del primer
// pendiente sale UN mensaje agrupado. En el flush: si el host tiene nativas,
// el badge se descarta (la nativa ya trae remitente+texto); si solo hay badge,
// sale la línea de contador. Edge aceptado (de antes): badge de chat muteado
// en la misma ventana que una nativa del mismo sitio se pierde.

function recordNative(appName, summary, rawBody) {
  const { origin, body } = splitOrigin(rawBody);
  const host = origin || appName;
  const p = pendingWake.get(host) || { natives: [], badge: null };
  p.natives.push({ summary, text: body });
  pendingWake.set(host, p);
  if (origin) lastNativeByOrigin.set(origin, Date.now());
  log(`PENDING nativa ${host} | ${summary}`);
  scheduleFlush();
}

function recordBadge(host, name, count) {
  const p = pendingWake.get(host) || { natives: [], badge: null };
  p.badge = { name, count };
  pendingWake.set(host, p);
  log(`PENDING badge ${host} count=${count}`);
  scheduleFlush();
}

function scheduleFlush() {
  if (!flushTimer) {
    flushTimer = setTimeout(flushAll, GLOBAL_FLUSH_MS);
    log(`flush en ${GLOBAL_FLUSH_MS / 1000}s`);
  }
}

async function flushAll() {
  flushTimer = null;
  const entries = [...pendingWake.entries()];
  pendingWake.clear();
  const lines = [];
  for (const [host, p] of entries) {
    if (p.natives.length) {
      for (const n of p.natives) lines.push(`• ${host}: ${n.summary}: ${n.text}`);
      if (p.badge) log(`badge de ${host} descartado (hay ${p.natives.length} nativas)`);
    } else if (p.badge) {
      const lastNative = lastNativeByOrigin.get(host) || 0;
      if (Date.now() - lastNative < BADGE_DEDUPE_MS) {
        log(`badge de ${host} suprimido (dedupe nativa cruzada)`);
        continue;
      }
      lines.push(`• ${host}: ${p.badge.count} mensaje${p.badge.count > 1 ? 's' : ''} sin leer`);
    }
  }
  if (!lines.length) return;
  const text = `Hay ${lines.length} notificacione${lines.length > 1 ? 's' : ''} nueva${lines.length > 1 ? 's' : ''}:\n${lines.join('\n')}`;
  await postToConnector(text);
}

const hub = http.createServer((req, res) => {
  if (req.method !== 'POST' || req.url !== '/badge') {
    res.writeHead(404).end();
    return;
  }
  let data = '';
  req.on('data', (c) => (data += c));
  req.on('end', () => {
    try {
      const { host, name, count } = JSON.parse(data);
      recordBadge(String(host || ''), String(name || host || ''), Number(count));
      res.writeHead(202).end('queued');
    } catch {
      res.writeHead(400).end('bad json');
    }
  });
});
hub.listen(HUB_PORT, '127.0.0.1', () => log(`hub up :${HUB_PORT}/badge`));
hub.on('error', (e) => log(`hub error: ${e.message} — sigo solo con nativas`));

const addr = resolveBusAddress();
if (!addr) { log('no bus address'); process.exit(1); }
const bus = dbus.sessionBus({ busAddress: addr });
const iface = new NotificationsIface('org.freedesktop.Notifications');
bus.export('/org/freedesktop/Notifications', iface);

const name = await bus.requestName('org.freedesktop.Notifications', 0);
// NameRequestReply: 1=primary owner, 2=in queue, 3=exists, 4=already owner
if (name === 1 || name === 4) {
  log(`daemon up — org.freedesktop.Notifications owned (reply ${name})`);
} else {
  log(`WARN no obtuve el nombre (reply ${name}); salgo`);
  process.exit(2);
}

bus.on('error', (e) => {
  log('bus error: ' + e.message + ' — salgo (start-notifyd reintenta)');
  process.exit(3);
});
process.on('SIGTERM', () => process.exit(0));
process.on('SIGINT', () => process.exit(0));
