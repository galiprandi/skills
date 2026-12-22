---
name: desktop-notification-listener
description: Wake the agent on new incoming messages and OS notifications with sender + text. Use when the user wants to be alerted about or respond automatically to new WhatsApp, X/Twitter, Instagram, Gmail, Telegram Web or any site/desktop notifications — including reacting in real time, with browser tabs closed (service workers + Chrome background mode). Implements org.freedesktop.Notifications on the session D-Bus and POSTs each notification to the agent's wake channel. For the standard bot pod environment (Xvnc + openbox minimal desktop, agent-browser Chrome, acp-connector on :7780).
---

# Desktop Notification Listener — wake with sender + text

> **Scope:** these instructions are for the standard bot pod environment
> (Xvnc + openbox minimal desktop with no notification daemon, Chrome
> launched via agent-browser, acp-connector HTTP on `127.0.0.1:7780`).
> Other environments exist but these scripts and steps were only verified
> here — elsewhere expect to need adaptations.

## What it does

A small daemon owns `org.freedesktop.Notifications` on the session bus.
Any app that emits a desktop notification (Chrome, libnotify clients,
anything speaking the spec) hits it; the daemon POSTs
`{text, chatId}` to the connector so you wake with the actual content:

```
[web.whatsapp.com] María: che, llegó el pedido
```

Label is the site origin when present (Chrome prepends it to the body),
else the app name — no suffix, no mapping table.

`Notify` also delivers `appIcon` (Chrome dumps the icon — often the
sender's avatar — to a `file:///tmp/...png` path), `actions`
(`default`/`settings` buttons), and hints (`desktop-entry`, `urgency`).
Available if you later want avatars or action buttons in the wake.

## Initial checklist

1. **Session D-Bus exists or is creatable** — `dbus-launch` available.
   Canonical bus = the autolaunch one (`~/.dbus/session-bus/<machine>-<display>`
   and X property `_DBUS_SESSION_BUS_ADDRESS`). Other buses can coexist;
   notifyd and Chrome must end up on the autolaunch one.
2. **No other notification daemon** owns `org.freedesktop.Notifications`
   (on a real desktop GNOME/KDE already owns it — this skill replaces or
   complements that role; in pod environments nobody owns it).
3. **Chrome is launched through a wrapper you control** — required for env
   injection (see gotchas). With agent-browser:
   `AGENT_BROWSER_EXECUTABLE_PATH=<skill>/scripts/bin/chrome`.
4. **Site has notification permission AND its in-site notification
   setting is on** — the browser permission alone is not enough: Gmail,
   Outlook and friends default to in-app toasts. Per-site steps +
   end-to-end verification checklist: `references/activation.md`.
5. **Chrome `background_mode.enabled = true`** in `<profile>/Local State`
   if you want notifications with all tabs closed (service worker + push).

## Install (happy path, verified)

```bash
# 1. Copy scripts somewhere stable, e.g. ~/notifyd/
mkdir -p ~/notifyd && cp -r scripts/* ~/notifyd/ && chmod +x ~/notifyd/start-notifyd.sh ~/notifyd/bin/chrome

# 2. Dependency
cd ~/notifyd && npm install dbus-next

# 3. Config (optional) — defaults shown
export CONNECTOR_URL=http://127.0.0.1:7780/prompt   # your wake endpoint
export OPERATOR_CHAT_ID=<chat id>                  # where replies go

# 4. Start daemon (idempotent, supervised — retries if the bus dies)
bash ~/notifyd/start-notifyd.sh

# 5. Autostart at boot — add to your desktop/entrypoint script:
bash "$HOME/notifyd/start-notifyd.sh" &

# 6. Launch Chrome through the wrapper (see gotchas):
AGENT_BROWSER_EXECUTABLE_PATH=$HOME/notifyd/bin/chrome ...
```

## Verify

Deterministic first — no Chrome or tabs needed; emits a synthetic `Notify`
on the bus and checks the log for `NOTIFY` + `POST 200`. Diagnoses each
failure mode in order (no bus → daemon down → filtered/suppressed →
connector down):

```bash
node scripts/test-e2e.mjs        # PASS/FAIL with a hint per failure
```

Then the Chrome leg (the least stable part):

```bash
# in any page with notification permission granted:
node browser.js eval "new Notification('test', {body:'hola'}); 'ok'"
tail scripts/notifyd.log        # expect: NOTIFY ... + POST 200
```

`notifyd.log` is the ground truth: `daemon up`, `NOTIFY`, `POST`,
`IGNORED`, `SUPPRESSED` per event.

## Listen/ignore on demand

`filters.json` next to the daemon, re-read per notification (no restart):

```json
{ "ignore": [ {"summary": "PICKLEBALL"}, {"body": "calendar.google.com"} ],
  "only": [] }
```

- Rule fields `app` / `summary` / `body`, substring, case-insensitive;
  all present fields must match. `summary` = title (chat/contact name for
  messaging sites). Chrome prepends the origin to `body`
  (`web.whatsapp.com\n\n<text>`), so per-site rules match on body.
- `only` empty = listen to everything; non-empty = allowlist.

## The two gotchas (why the wrapper exists)

- **`XDG_CURRENT_DESKTOP`**: under an unknown DE (openbox, no var) Chrome
  uses its internal toast UI and never touches D-Bus — notifications are
  accepted and silently dropped. The wrapper exports `GNOME` so Chrome
  picks the freedesktop backend.
- **`DBUS_SESSION_BUS_ADDRESS`**: Chrome's bundled D-Bus client does NOT
  autolaunch — without the env var it can't find the session bus at all.
  The wrapper resolves it via `dbus-launch --autolaunch`, which also
  guarantees the bus is alive and registered for every other client.

Both failures are invisible: `showNotification()` resolves fine and
nothing reaches the bus. If notifications stop arriving, check
`notifyd.log` first, then confirm Chrome runs through the wrapper.

## Site behavior: the active tab suppresses notifications

Sites like WhatsApp Web skip `showNotification()` while their tab is the
active one (`document.visibilityState === 'visible'`). Messages arriving
while the agent works inside that tab never reach D-Bus — verified
2026-12-09: WhatsApp's own test notification reached notifyd, real
messages did not.

Two consequences:

- **agent-browser activates any tab it touches** — `eval` included. You
  cannot probe a tab's natural visibilityState without contaminating it;
  checking makes it visible.
- **Park focus when done**: finish work in the site tab, then activate a
  throwaway tab so the site goes hidden and native notifications flow.
  Keep a permanent `about:blank` "parking" tab for this
  (`tab-new about:blank --name parking`, then `exec tab <id>`). Do not
  close the site tab if another channel (e.g. a badge/title listener)
  depends on it staying open. If pushes still don't arrive with the site
  hidden, closing the tab entirely (service-worker push only) is the
  last resort — it makes this listener the sole signal.

**Granting notification permission without user gestures**: CDP
`Browser.setPermission`/`Browser.grantPermissions` return success but
do not take effect in this setup, and `Notification.requestPermission()`
from eval is ignored (no user gesture). The durable path is the
Preferences file — `Default/Preferences` →
`profile.content_settings.exceptions.notifications` →
`"https://<origin>,*": {"last_modified": "<µs>", "setting": 1}`. Chrome
reads it only at startup and overwrites it on exit: always close Chrome
first, edit, relaunch.

**Restart cleanly, never pkill**: `Browser.close` over the browser-level
CDP websocket is a graceful shutdown — site sessions (WhatsApp Web,
Microsoft SSO) survive the relaunch. A SIGKILL mid-write invalidated the
WhatsApp Web pairing (verified 2026-12-09). Also beware of parallel
instances: an automation layer can spawn its own Chrome with a temp
`user-data-dir` (e.g. `/tmp/agent-browser-chrome-*`) — work done there
(including logins) is ephemeral and invisible to the real profile.

**Muted chats never notify** (verified 2026-12-09, WhatsApp group with
"notification settings → muted always"): a muted conversation emits no
native notification at all — any fallback channel (badge count) is the
only possible wake for it, and it will always arrive context-free. Check
mute status in the chat's info panel before suspecting the pipeline.

## Badge hub + global wake window

`notifyd` also listens on `POST http://127.0.0.1:7790/badge` for a
companion extension/watcher that reports unread-badge counts as JSON
`{"host": "web.whatsapp.com", "name": "WhatsApp", "count": 3}`. This makes
notifyd the single decision point for all wake sources:

- **Global window (30s):** every event — native notifications AND badge
  counts — accumulates per host, and 30s after the first pending event
  ONE grouped wake is sent:
  `Hay N notificaciones nuevas:\n• <host>: remitente: texto\n• <host>: N sin leer`.
- **Dedupe at flush:** a host's badge line is dropped when the same
  window already holds natives for it (better info), or when a native
  for that host went out within the last `BADGE_DEDUPE_MS` (cross-window
  echo). Known accepted edge: a badge for a *muted* chat landing in the
  same window as a native from the same site is lost; the unread count
  remains visible when the app opens.
- Watcher fallback: the watcher should POST to the hub first and, on
  connection failure, POST straight to the connector — this preserves the
  badge channel when notifyd is down.

Tune via env: `HUB_PORT`, `GLOBAL_FLUSH_MS`, `BADGE_DEDUPE_MS`.

**Badge watcher: avoid phantom wakes (verified 2026-12-22).** A site's
title can flap back to `(1)` without a real message (e.g. Facebook
re-paints the tab title for saved-search alerts). A watcher that alerts
on *any* positive count, with a cooldown-based re-alert, will fire again
and again. Rules for the watcher:

- Alert only when the count genuinely **increases** (`count > last`),
  never on a cooldown "still unread" re-alert.
- After the count drops to 0 (read), ignore the same count coming back
  within a short grace window (e.g. 10 min): it is the same phantom
  re-painted by the site.
- Persist the per-host state in `chrome.storage.local` (not only in
  memory): the extension service worker restarts on reload/idle and an
  in-memory state resets to 0, making the phantom look like an increase.
- Never POST test payloads to the hub (`test.invalid`, `probe.invalid`):
  the connector queue delivers them later as real wakes. Check the hub
  with GET or `test-e2e.mjs` instead; probe with a real host and clear
  the queue (`/queue clear`) if needed.

## Wakes arriving mid-task

A wake prompt can land while you are working on something else. Policy:

- **Cheap triage first**: if the wake unblocks or answers the in-flight
  task (the reply you were waiting on, an approval, a login), consume it
  immediately — deferring it deadlocks the task on the input it needs.
- **Otherwise queue it**: finish the current work unit to a safe state
  (no half-sent messages, no half-edited forms), then attend the wake —
  fold it into the same reply that closes the task when possible.
- **Never drop silently**: if you can't attend soon, say so in one line;
  a wake ignored without a trace looks like a lost message to the user.

## Tuning

- `MIN_REPEAT_MS` (15s): dedupe identical content.
- `GLOBAL_FLUSH_MS` (30s): the global wake window — all sources batch
  into one grouped message; first event in a quiet period is delayed up
  to the window.
- `BADGE_DEDUPE_MS` (60s): badge suppression window after a native.
- Edit them in `notifyd.mjs`; restart via killing the node process (the
  supervisor respawns it).
- **After `skills update`**: updating this skill replaces the scripts dir
  while the daemon is running — the old process keeps appending to a
  deleted inode and `notifyd.log` "disappears". Kill the node PID after
  every update; the supervisor respawns it against the new files. Any
  notification arriving in the restart window is lost (the bus is
  fire-and-forget).

## Files

- `scripts/notifyd.mjs` — the D-Bus daemon (needs `dbus-next`)
- `scripts/start-notifyd.sh` — idempotent supervised launcher
- `scripts/bin/chrome` — Chrome wrapper with env injection
- `scripts/filters.json` — seed filter file (empty = listen all)
