---
name: google-workspace-cli
description: Read and write Gmail, Google Calendar, Contacts/People, Tasks, Drive, Docs, Sheets and Slides from the shell with the official Google Workspace CLI (gwscli). Use whenever the agent needs Gmail, Calendar, contacts, tasks or Drive data on a machine with its own shell, when setting up that access from scratch (gcloud project, APIs, OAuth client, login), or when the user uses the Google suite daily and asks for anything that lives in it. Covers installation, project setup, the web-only OAuth steps, token refresh, per-service commands, file downloads and the frequent errors. Prefer this over the browser for the Google suite.
---

# Google Workspace CLI


Guía probada el 2026-12-03 de punta a punta. Resultado: la CLI lee y escribe Gmail, Calendar,
People, Tasks, Drive, Docs, Sheets y Slides, y renueva el token sola.

**Flujo aceptado**: pasos de instalación y proyecto por terminal, y pasos de credenciales y
consentimiento por web. Las pantallas web son obligatorias: Google no las expone por API ni por
CLI. El objetivo es que sean pocas, guiadas y verificables.

---

## 1. Instalar las CLI necesarias

### 1.1 Google Workspace CLI (`gwscli`)

Es el CLI oficial de Google, se baja de `dl.google.com`. No confundir con `gws`, que es comunitario.

```bash
mkdir -p ~/.local/bin
curl -fsSL https://dl.google.com/workspace-cli/linux/gwscli -o ~/.local/bin/gwscli
chmod +x ~/.local/bin/gwscli
curl -fsSL https://dl.google.com/workspace-cli/README.md -o ~/.gwscli/README.md
curl -fsSL https://dl.google.com/workspace-cli/NOTICES.txt -o ~/.gwscli/NOTICES.txt
~/.local/bin/gwscli version
```

Esperado: `gwscli version 1.0.6.1026726559` (o superior).

Binarios para otras plataformas, con la misma base `https://dl.google.com/workspace-cli/`:

- Linux ARM64: `linux_arm64/gwscli`
- macOS Silicon: `macos_silicon/gwscli`
- macOS Intel: `macos_intel/gwscli`
- Windows: `windows/gwscli.exe`
- Windows ARM64: `windows_arm64/gwscli.exe`

Conveniencia opcional para el agente: `gwscli skills install --dir <carpeta de skills>`

### 1.2 Google Cloud CLI (`gcloud`)

Necesaria para crear el proyecto y habilitar APIs.

```bash
curl -fsSL https://dl.google.com/dl/cloudsdk/channels/rapid/downloads/google-cloud-cli-linux-x86_64.tar.gz \
  -o /tmp/gcloud.tgz
tar -xzf /tmp/gcloud.tgz -C "$HOME"
"$HOME/google-cloud-sdk/install.sh" --quiet --usage-reporting false --path-update false --command-completion false
export PATH="$HOME/google-cloud-sdk/bin:$PATH"
gcloud version
```

Esperado: `Google Cloud SDK 594.0.1` (o superior).

Después, una sola vez, login con la cuenta de Google que va a usar el agente:

```bash
gcloud auth login
gcloud config set project <PROJECT_ID>
```

### 1.3 Por qué son dos CLI y no una

| CLI | Para qué | Se podría evitar |
|---|---|---|
| `gwscli` | Habla con Gmail, Calendar, People, Tasks, Drive, Docs, Sheets y Slides | No: es la única que hace el trabajo |
| `gcloud` | Crea el proyecto, habilita APIs y administra la cuenta de Google Cloud | Sí, si el proyecto ya existe y tiene las APIs prendidas |

`gcloud` no es para la suite: es el administrador de la infraestructura de Google Cloud. La suite
la toca `gwscli`. Si un agente recibe un proyecto ya creado con las APIs habilitadas, le alcanza con
`gwscli` y no necesita `gcloud`.

### 1.4 Lo que se configura por UI y por qué

La configuración se hace por la consola web porque **Google no expone API ni CLI** para:

- Crear la pantalla de consentimiento.
- Crear un cliente OAuth de consent screen y obtener su secret.
- Agregar usuarios de prueba.

Verificado: `gcloud iam oauth-clients` existe pero es para *workforce OAuth clients* (usuarios
federados entrando a Google Cloud), no para este caso. La IAP OAuth Admin API está deprecada y se
apaga en marzo de 2026. No hay otra vía. Por eso la terminal hace proyecto y APIs, y la web hace
credenciales y consentimiento.

### 1.5 Verificación después de instalar

```bash
~/.local/bin/gwscli version        # -> gwscli version 1.0.6... o superior
"$HOME/google-cloud-sdk/bin/gcloud" version   # -> Google Cloud SDK 594.0.1 o superior
gcloud auth list --format="value(account)"    # -> el mail del dueño
```

Si `gwscli version` falla con "command not found", `~/.local/bin` no está en el `PATH`. Agregarlo:

```bash
echo 'export PATH="$HOME/.local/bin:$HOME/google-cloud-sdk/bin:$PATH"' >> ~/.bashrc
```

Si `gcloud auth list` vuelve vacío, falta el login del paso 1.2.

---

## 2. Crear el proyecto

El proyecto lleva el nombre del agente.

```bash
PROJECT_NAME="Donna"                                  # nombre del agente
PROJECT_ID="donna-$(date +%s | tail -c 5)"            # 6 a 30 chars, minúsculas y guiones
gcloud projects create "$PROJECT_ID" --name="$PROJECT_NAME"
gcloud config set project "$PROJECT_ID"
gcloud projects describe "$PROJECT_ID" --format="value(projectId,name,lifecycleState)"
```

Esperado: `<PROJECT_ID>  Donna  ACTIVE`. Tarda unos 7 segundos.

---

## 3. Habilitar las APIs

```bash
gcloud services enable \
  gmail.googleapis.com calendar-json.googleapis.com people.googleapis.com \
  drive.googleapis.com slides.googleapis.com \
  gmailmcp.googleapis.com calendarmcp.googleapis.com docsmcp.googleapis.com \
  drivemcp.googleapis.com sheetsmcp.googleapis.com tasksmcp.googleapis.com \
  chatmcp.googleapis.com
```

Verificar:

```bash
gcloud services list --enabled --format="value(config.name)" | grep -cE "gmail|calendar|people|drive|mcp|slides"
```

Esperado: 12. Tarda unos 4 segundos.

Las `*mcp` son obligatorias: la CLI no pega contra la API clásica, pega contra la API MCP de cada
servicio. Sin ellas responde "has not been used in project".

---

## 4. Consent screen (web)

Abrir:

```
https://console.cloud.google.com/auth/overview/create?project=<PROJECT_ID>
```

Completar los cuatro pasos:

1. Información de la app: nombre (el del agente) y correo de asistencia.
2. Público: **Usuarios externos**.
3. Información de contacto: correo del dueño. Escribirlo y presionar **Tab** para que quede como chip.
4. Finalizar: tildar la política de datos y tocar **Crear**.

---

## 5. Cliente OAuth (web)

En `https://console.cloud.google.com/auth/clients` del mismo proyecto: **Crear cliente de OAuth**.

1. Tipo de aplicación: **App de escritorio**.
2. Nombre: el del agente.
3. Tildar **"Usar este cliente para un agente potenciado por IA"**.
4. **Crear** y en el diálogo tocar **Descargar JSON**.

El JSON con el secret se puede descargar **una sola vez**. Bajarlo antes de cerrar el diálogo.

---

## 6. Usuarios de prueba (web)

En `https://console.cloud.google.com/auth/audience` del mismo proyecto:

1. **Add users**.
2. Escribir el correo del dueño y presionar **Tab** para que se convierta en chip.
3. **Guardar**.
4. Verificar que el contador diga `1 usuario (1 de prueba, 0 de otro tipo)`.

Saltear este paso hace que el login falle con "Acceso bloqueado: la app no ha completado el proceso
de verificación".

---

## 7. Registrar el cliente en la CLI

```bash
printf 'Y\n' | gwscli auth setup --oauth_client_file=/ruta/client_secret.json
```

Esperado: `Successfully configured OAuth client credentials`.

`auth setup` es destructivo: hace logout de tokens previos y pide `Y` por stdin.

---

## 8. Login

```bash
gwscli auth login gmail calendar people tasks drive docs sheets slides
```

La terminal imprime una URL y deja un listener en `127.0.0.1:<puerto aleatorio>`, con 5 minutos
de margen.

Abrir la URL **en el mismo navegador de esa máquina**:

1. Elegir la cuenta.
2. **Continuar**.
3. Ante la pantalla "Google no ha verificado esta aplicación": **Continuar**.
4. **Seleccionar todo** (27 permisos).
5. **Continuar**.

La página final dice `Authorization successful!`.

Verificar:

```bash
gwscli auth status
```

Esperado: `"auth_method": "oauth2"` y `"has_refresh_token": true`.

Desde acá la CLI renueva el token sola. No hace falta pasar tokens a mano.

---

## 9. Verificar acceso

### Lectura

```bash
gwscli gmail list_labels
gwscli calendar list_calendars
gwscli people get_user_profile
gwscli tasks list_task_lists
gwscli drive list_recent_files --pageSize 2
```

### Escritura (obligatoria, no alcanza con leer)

```bash
# 1. Crear un doc de prueba
gwscli drive create_file --title "PRUEBA DOCS CLI" \
  --textContent "Documento de prueba." --contentMimeType "text/plain"

# 2. Leerlo
gwscli docs read_doc --documentId <id>

# 3. Modificarlo
gwscli docs update_doc --documentId <id> \
  --requests '[{"insertText":{"location":{"index":1},"text":"Agregado por la CLI. "}}]'

# 4. Mandarlo a papelera y confirmar
gwscli drive trash_file --fileId <id>
gwscli drive get_file_metadata --fileId <id>     # -> "trashed": true

# 5. Escritura en Gmail: archivar un mail
gwscli gmail unlabel_thread --threadId <id> --labelIds INBOX
```

Cada escritura pide **dos** confirmaciones por stdin. Responder `ALLOW_ONCE` dos veces.

Para archivar en Gmail se quita la etiqueta `INBOX` con `unlabel_thread`. Usar `label_thread` con
`INBOX` no archiva: vuelve a agregar la etiqueta.

---

## 9b. Descargar archivos de Drive

`download_file_content` baja el archivo y lo deja en disco. **No devuelve base64**, aunque el
nombre del comando lo sugiera: el JSON trae la ruta, el tamaño y el MIME de exportación.

```bash
gwscli drive download_file_content --fileId <id>
```

Salida real:

```json
{
  "exportMimeType": "application/pdf",
  "filePath": "drive_downloads/<id>/<id>.pdf",
  "fileSize": 351142,
  "sizeBytes": 351142
}
```

### Carpeta de destino

La ruta `drive_downloads/` es **relativa al directorio donde se ejecuta el comando** y no se puede
cambiar con un flag ni con una variable de entorno. Para elegir dónde baja el archivo, cambiar de
directorio antes de ejecutar:

```bash
cd /ruta/de/trabajo && gwscli drive download_file_content --fileId <id>
```

### Renombrar y mover

El archivo se guarda con el ID como nombre, así que el título se pierde. Después de bajar, siempre
renombrar y mover a la carpeta de descargas:

```bash
mv drive_downloads/<id>/<id>.pdf "../downloads/<Nombre real>.pdf"
rm -rf drive_downloads
```

Convención: `<Tipo> <fecha>.<ext>`, por ejemplo `Recibo de sueldo 2026-11.pdf`. Así quedan
ordenados junto a los demás archivos descargados.

### Leer el contenido

- PDF: `pdftotext -layout <archivo> <salida>.txt`
- Documentos nativos de Google: usar `docs read_doc` en lugar de descargar.
- Para buscar el archivo primero: `gwscli drive search_files --query "title contains '<palabra>'"`

### Lo que verificar después de bajar

- `fileSize` del JSON contra el tamaño en disco.
- Que el archivo abre (un PDF truncado se nota al extraer texto).
- Tiempo real medido: 351 KB en 3 segundos, incluidas las dos confirmaciones.

### Para Google Docs, Sheets y Slides

No hace falta descargar: `docs read_doc`, `sheets get_spreadsheet`, `slides read_presentation`
devuelven el contenido estructurado.

---

## 10. Tiempos reales

- Crear proyecto: 7 s
- Habilitar las 12 APIs: 4 s
- Pantallas web (pasos 4, 5, 6 y 8): unos 5 minutos
- Login con 27 permisos: menos de 1 minuto

---

## 11. Errores frecuentes

| Síntoma | Causa | Solución |
|---|---|---|
| `has not been used in project` | Falta la API `*mcp` del servicio | Habilitarla con `gcloud services enable` |
| `Acceso bloqueado` / `access_denied` | El correo no está en usuarios de prueba | Paso 6 |
| `Required parameter is missing: response_type` | El link se abrió desde otro dispositivo y llegó cortado | Abrir el link en la misma máquina |
| `authentication timed out after 5m0s` | Pasaron más de 5 minutos | Lanzar `auth login` de nuevo |
| `confirmation required via stdin` | Falta responder la confirmación | Pipear `ALLOW_ONCE` por stdin |
| `unknown flag` | El flag no es el nombre del campo de la API | Consultar `gwscli <servicio> <comando> --help` |
| `insufficient authentication scopes` | El login no incluyó ese servicio | Repetir el paso 8 con el servicio agregado |

Los flags se descubren con `--help`, que consulta el backend y devuelve los vigentes. La estructura
de la respuesta se ve con `--schema`.

---

## 12. Reglas para el agente

- Los flags se descubren con `--help`, que consulta el backend y devuelve los vigentes. La
  estructura de la respuesta se ve con `--schema`.
- Un link de login se usa una sola vez, y solo si el proceso está vivo y el puerto escuchando.
  Nunca reutilizar links viejos.
- No matar ni probar a mano el listener mientras el login espera: cierra el proceso.
- No crear ni borrar proyectos sin OK del dueño. El borrado es recuperable 30 días, y mientras
  tanto la lista tarda en actualizarse.
- El agente no puede saltarse las cuatro pantallas web. Lo que sí puede es tenerlas abiertas,
  completarlas y dejar verificada cada una.
- El login de la CLI solo se completa en la misma máquina: el redirect es `127.0.0.1` y no se
  puede cambiar desde el cliente OAuth.
