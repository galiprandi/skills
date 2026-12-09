#!/usr/bin/env node
// notifyd — implementa org.freedesktop.Notifications en el session bus y
// reenvía cada notificación de Chrome al acp-connector (POST /prompt).
// A diferencia del hook de badges: el wake trae remitente + texto, y los
// service workers emiten aunque no haya tab abierta (Chrome en background).
import { readFileSync, appendFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import dbus from 'dbus-next';

const DIR = dirname(fileURLToPath(import.meta.url));
const CONNECTOR = process.env.CONNECTOR_URL || 'http://127.0.0.1:7780/prompt';
const OPERATOR_CHAT_ID = Number(process.env.OPERATOR_CHAT_ID || 951169665);
const LOG = join(DIR, 'notifyd.log');
const MIN_REPEAT_MS = 15000;
// Cooldown por chat (app+summary): una ráfaga de mensajes = un solo wake;
// el agente abre la app y ve todo lo pendiente. Misma lógica que el
// anti-spam de 120s del hook de badges.
const CHAT_COOLDOWN_MS = 120000;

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
const lastChatNotify = new Map(); // appName|summary -> ts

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
      const chatKey = `${appName}|${summary}`;
      const chatPrev = lastChatNotify.get(chatKey) || 0;
      if (Date.now() - prev > MIN_REPEAT_MS) {
        lastSeen.set(key, Date.now());
        if (Date.now() - chatPrev > CHAT_COOLDOWN_MS) {
          lastChatNotify.set(chatKey, Date.now());
          forward(appName, summary, body);
        } else {
          log(`SUPPRESSED cooldown: ${summary}`);
        }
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
// como identidad del sitio (es lo que importa, no "Google Chrome").
const SITE_NAMES = {
  'web.whatsapp.com': 'WhatsApp',
  'mail.google.com': 'Gmail',
  'outlook.cloud.microsoft': 'Outlook',
  'outlook.live.com': 'Outlook',
  'x.com': 'X',
  'twitter.com': 'X',
  'instagram.com': 'Instagram',
  'www.instagram.com': 'Instagram',
  'web.telegram.org': 'Telegram',
  'facebook.com': 'Facebook',
  'www.facebook.com': 'Facebook',
  'messenger.com': 'Messenger',
  'app.swissmedical.com.ar': 'Swiss Medical',
};

function splitOrigin(body) {
  const m = body.match(/^([a-z0-9.-]+\.[a-z]{2,})(\/[^\s]*)?\n\n?/i);
  return m ? { origin: m[1], body: body.slice(m[0].length) } : { origin: null, body };
}

async function forward(appName, summary, rawBody) {
  const { origin, body } = splitOrigin(rawBody);
  const label = (origin && (SITE_NAMES[origin] || origin)) || appName;
  const text = `[${label}] ${summary}: ${body}`;
  try {
    const res = await fetch(CONNECTOR, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, chatId: OPERATOR_CHAT_ID }),
    });
    log(`POST ${res.status}: ${text.slice(0, 120)}`);
  } catch (e) {
    log(`POST fail: ${e.message}`);
  }
}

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
