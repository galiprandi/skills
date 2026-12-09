# Site activation guide — making real sites notify

Two layers must BOTH be on for a site to reach notifyd:

1. **Browser permission** — Chrome-level, per origin
2. **In-site setting** — the app's own notification toggle/style

Plus `background_mode.enabled = true` in the profile's `Local State` if you
want notifications with all tabs closed (service worker + push).

## 1. Browser permission (profile file, Chrome stopped)

Edit `<profile>/Default/Preferences` with Chrome NOT running (it overwrites
the file on exit):

```python
import json, time
wts = str(int((time.time() + 11644473600) * 1e6))  # webkit ts
p = '<profile>/Default/Preferences'
pref = json.load(open(p))
exc = pref['profile']['content_settings']['exceptions'].setdefault('notifications', {})
exc['https://<site-origin>,*'] = {'last_modified': wts, 'setting': 1}  # 1=allow
json.dump(pref, open(p, 'w'))
```

Careful with redirects: the effective origin is what `location.origin`
reports, not the URL you typed (work Outlook lands on
`outlook.cloud.microsoft`). Verify with
`browser.js eval "Notification.permission"` — must return `"granted"`.

## 2. In-site settings (the ones we verified)

- **WhatsApp Web** — asks permission on first message; nothing else needed.
  Uses service worker notifications.
- **Gmail** — `mail.google.com/mail/u/0/#settings/general` → "Notificaciones
  de escritorio" → "Habilitar notificaciones de correo nuevo".
- **Outlook (cloud.microsoft / new OWA)** —
  `outlook.cloud.microsoft/mail/options/general/notifications` → enable the
  switches AND set the per-type style: expand "Opciones de notificación de
  Correo" → "Estilo de la notificación" → **"Explorador"** (default "Alerta"
  is an in-app toast that never reaches the OS).

Other sites follow the same pattern: look for a notification style/toggle
that says "browser", "system" or "desktop" — the in-app toast style is
invisible to D-Bus.

## 3. Verification checklist

Per site, in order:

- [ ] `eval "Notification.permission"` on the site → `"granted"`
- [ ] Manual emit works: `eval "new Notification('t',{body:'x'}); 'ok'"`
      → `notifyd.log` shows `NOTIFY` + `POST 200` within seconds
- [ ] Same via SW if the site has one:
      `navigator.serviceWorker.ready.then(r=>r.showNotification('t',{body:'x'}))`
- [ ] **Real trigger**: produce a real event (send yourself a mail/message
      from another account/device) with the site tab OPEN BUT UNFOCUSED —
      apps suppress notifications while you're looking at them. Then check
      `NOTIFY` + `POST 200` in `notifyd.log` and confirm the agent woke.
- [ ] Tab-closed check (only if background_mode is on): close the site tab,
      repeat the real event, confirm the wake again.

Known real-world caveat: mail/chat apps may apply their own heuristics
(user idle, focused-inbox rules, already-seen-state) before calling the
notification API — a silent real-event test while you were actively using
the tab does NOT mean it's broken. If `eval` notifications work but a real
event doesn't, suspect app-side suppression first, D-Bus last.
