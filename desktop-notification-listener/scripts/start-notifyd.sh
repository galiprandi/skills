#!/bin/bash
# start-notifyd.sh — levanta notifyd supervisado en el bus canónico.
#
# El bus de autolaunch (dbus-launch --autolaunch) es el que encuentra
# Chrome: libdbus lo resuelve vía propiedad X _DBUS_SESSION_BUS_ADDRESS
# y/o ~/.dbus/session-bus/<machine>-<display>. notifyd tiene que estar
# en ESE bus para recibir las notificaciones de Chrome.
#
# El supervisor reintenta cada 5s: si el session bus muere (restart del
# pod recrea /tmp), notifyd sale con error y vuelve a intentarlo hasta
# que dbus-launch cree el bus nuevo.
#
# Idempotente: si ya hay un supervisor corriendo, no hace nada.
# Uso: bash <este-directorio>/start-notifyd.sh
set -u

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if pgrep -f 'node .*notifyd\.mjs' >/dev/null 2>&1 || pgrep -f 'NOTIFYD_SUPERVISOR_LOOP' >/dev/null 2>&1; then
  echo "notifyd ya está corriendo"
  exit 0
fi

export NOTIFYD_DIR="$DIR"
nohup bash -c '
  : NOTIFYD_SUPERVISOR_LOOP
  while true; do
    MID="$(cat /etc/machine-id 2>/dev/null || cat /var/lib/dbus/machine-id)"
    eval "$(DISPLAY="${DISPLAY:-:1}" XAUTHORITY="$HOME/.Xauthority" dbus-launch --autolaunch "$MID" --sh-syntax 2>/dev/null)" || true
    export DBUS_SESSION_BUS_ADDRESS
    node "$NOTIFYD_DIR/notifyd.mjs" >> "$NOTIFYD_DIR/notifyd.log" 2>&1
    sleep 5
  done
' >> "$DIR/notifyd.log" 2>&1 &
disown
sleep 2
if pgrep -f 'node .*notifyd\.mjs' >/dev/null 2>&1; then
  echo "notifyd arriba (supervisado)"
else
  echo "ERROR: notifyd no levantó" >&2
  exit 1
fi
