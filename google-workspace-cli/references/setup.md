# Setup: install and configure gwscli from scratch

One-time procedure per machine. Read this only if `gwscli auth status` does not return
`"has_refresh_token": true`. Verified end-to-end on 2026-12-03, corrections verified 2026-12-04.

**Accepted flow**: installation and project steps happen in the terminal; credential and consent
steps happen on the web. The web screens are mandatory: Google exposes them neither via API nor
via CLI. The goal is to keep them few, guided and verifiable.

---

## 0. Interactive auth commands: read BEFORE running any of them

**Golden rule (Germán 2026-12-10):** if the agent can drive the automated
browser and the user's account is already logged in there (e.g. the Google
session lives in the browser profile), the WHOLE flow is done autonomously —
account chooser, consent screens, client creation, JSON download, login.
Never ask the user to intervene in a step the agent can click through itself;
human help is reserved strictly for steps the agent cannot perform (typing a
password that exists nowhere in the profile, captchas, 2FA).

`gcloud auth login` and `gwscli auth login` are interactive and long-lived.
Agents repeatedly fail them by treating them as normal commands. Rules learned
the hard way:

- **Always run them in a persistent TTY session from the start**, never in a
  one-shot shell. A process started in a fire-and-forget shell dies with the
  shell, and the OAuth listener dies with it. Restarting in a TTY after a
  failure wastes the whole flow.
- **Never transcribe a URL by reading the terminal.** Auth URLs are very
  long and narrow terminals wrap them; a retyped or patched URL is an error
  factory. Capture it mechanically instead: redirect output to a file
  (`gcloud auth login --no-launch-browser 2>&1 | tee /tmp/auth.log` or
  reading the TTY scrollback programmatically) and copy from there.
- **Widen the terminal before starting** if you must read output visually.
- **`gcloud auth login` needs a paste-back**: after consenting in the browser,
  Google shows a code that must be pasted back into the waiting prompt. The
  TTY session must stay open and attended; do not start it and walk away.
- **`gwscli auth login` opens a listener on 127.0.0.1:<random port> with a
  5-minute window.** Prepare everything before launching it (browser open,
  Google session already logged in with the right account), then run it and
  complete the browser steps immediately.
- The browser that completes the consent must be on the SAME machine as the
  listener. In the assistant context that means the automated browser.
- Never improvise by patching URLs from previous runs: state, port and
  challenge differ per run. If a run dies, restart the command cleanly.

---

## 1. Install the required CLIs

### 1.1 Google Workspace CLI (`gwscli`)

This is Google's official CLI, downloaded from `dl.google.com`. Not to be confused with `gws`,
which is a community tool.

```bash
mkdir -p ~/.local/bin ~/.gwscli
curl -fsSL https://dl.google.com/workspace-cli/linux/gwscli -o ~/.local/bin/gwscli
chmod +x ~/.local/bin/gwscli
curl -fsSL https://dl.google.com/workspace-cli/README.md -o ~/.gwscli/README.md
curl -fsSL https://dl.google.com/workspace-cli/NOTICES.txt -o ~/.gwscli/NOTICES.txt
~/.local/bin/gwscli version
```

Expected: `gwscli version 1.0.6.1026726559` (or higher).

Binaries for other platforms, same base `https://dl.google.com/workspace-cli/`:

- Linux ARM64: `linux_arm64/gwscli`
- macOS Silicon: `macos_silicon/gwscli`
- macOS Intel: `macos_intel/gwscli`
- Windows: `windows/gwscli.exe`
- Windows ARM64: `windows_arm64/gwscli.exe`

Optional convenience for the agent: `gwscli skills install --dir <skills folder>`

### 1.2 Google Cloud CLI (`gcloud`)

Needed to create the project and enable APIs.

```bash
curl -fsSL https://dl.google.com/dl/cloudsdk/channels/rapid/downloads/google-cloud-cli-linux-x86_64.tar.gz \
  -o /tmp/gcloud.tgz
tar -xzf /tmp/gcloud.tgz -C "$HOME"
"$HOME/google-cloud-sdk/install.sh" --quiet --usage-reporting false --path-update false --command-completion false
export PATH="$HOME/google-cloud-sdk/bin:$PATH"
gcloud version
```

Expected: `Google Cloud SDK 594.0.1` (or higher).

Then, once only, log in with the Google account the agent will use:

```bash
gcloud auth login
gcloud config set project <PROJECT_ID>
```

### 1.3 Why two CLIs and not one

| CLI | Purpose | Can it be avoided |
|---|---|---|
| `gwscli` | Talks to Gmail, Calendar, People, Tasks, Drive, Docs, Sheets and Slides | No: it is the only one that does the work |
| `gcloud` | Creates the project, enables APIs and manages the Google Cloud account | Yes, if the project already exists with the APIs enabled |

`gcloud` is not for the suite: it is the administrator of Google Cloud infrastructure. The suite
is handled by `gwscli`. If an agent is handed a project already created with the APIs enabled,
`gwscli` alone is enough and `gcloud` is not needed.

### 1.4 What is configured via UI and why

Configuration happens in the web console because **Google exposes no API or CLI** for:

- Creating the consent screen.
- Creating a consent-screen OAuth client and obtaining its secret.
- Adding test users.

Verified: `gcloud iam oauth-clients` exists but it is for *workforce OAuth clients* (federated
users signing into Google Cloud), not for this case. The IAP OAuth Admin API is deprecated and
shuts down in March 2026. There is no other path. That is why the terminal handles project and
APIs, and the web handles credentials and consent.

### 1.5 Verification after install

```bash
~/.local/bin/gwscli version        # -> gwscli version 1.0.6... or higher
"$HOME/google-cloud-sdk/bin/gcloud" version   # -> Google Cloud SDK 594.0.1 or higher
gcloud auth list --format="value(account)"    # -> the owner's email
```

If `gwscli version` fails with "command not found", `~/.local/bin` is not in the `PATH`. Add it:

```bash
echo 'export PATH="$HOME/.local/bin:$HOME/google-cloud-sdk/bin:$PATH"' >> ~/.bashrc
```

If `gcloud auth list` comes back empty, the login from step 1.2 is missing.

---

## 2. Create the project

The project is named after the agent.

```bash
PROJECT_NAME="example-agent"                                  # agent name
PROJECT_ID="example-agent-$(openssl rand -hex 3)"             # project IDs: 6-30 chars, lowercase letters, digits, dashes
gcloud projects create "$PROJECT_ID" --name="$PROJECT_NAME"
gcloud config set project "$PROJECT_ID"
gcloud projects describe "$PROJECT_ID" --format="value(projectId,name,lifecycleState)"
```

Expected: `<PROJECT_ID>  example-agent  ACTIVE`. Takes about 7 seconds.

---

## 3. Enable the APIs

```bash
gcloud services enable \
  people.googleapis.com \
  gmailmcp.googleapis.com calendarmcp.googleapis.com docsmcp.googleapis.com \
  drivemcp.googleapis.com sheetsmcp.googleapis.com tasksmcp.googleapis.com \
  slidesmcp.googleapis.com
```

Verify:

```bash
gcloud services list --enabled --format="value(config.name)" \
  | grep -cxE "(people|gmailmcp|calendarmcp|docsmcp|drivemcp|sheetsmcp|tasksmcp|slidesmcp)\.googleapis\.com"
```

Expected: 8. Takes about 4 seconds.

Which API each service actually uses — verified 2026-12-04 by disabling each classic API and
re-testing reads and writes:

| Service | Required API | Notes |
|---|---|---|
| Gmail, Calendar, Drive, Docs, Sheets, Tasks, Slides | the `*mcp` variant only | the CLI is a client of the MCP endpoints; the classic APIs are never hit |
| People | `people.googleapis.com` (classic) | exception: no `peoplemcp` variant exists |

Without the right one the CLI responds "has not been used in project". Do not add the classic
`gmail`/`calendar-json`/`drive`/`slides` APIs: they are dead weight. If you also need Google
Chat, add `chatmcp.googleapis.com` here and `chat` to the login in step 8 — it works but is
outside this guide's scope.

---

## 4. Consent screen (web)

Open:

```
https://console.cloud.google.com/auth/overview/create?project=<PROJECT_ID>
```

Complete the four steps:

1. App information: name (the agent's) and support email.
2. Audience: **External users**.
3. Contact information: the owner's email. Type it and press **Tab** so it becomes a chip.
4. Finish: check the data policy box and click **Create**.

---

## 5. OAuth client (web)

In `https://console.cloud.google.com/auth/clients` of the same project: **Create OAuth client**.

1. Application type: **Desktop app**.
2. Name: the agent's.
3. Check **"Use this client for an AI-powered agent"**.
4. **Create** and in the dialog click **Download JSON**.

The JSON with the secret can be downloaded **only once**. Download it before closing the dialog.

Store the file somewhere durable and private (it cannot be re-downloaded), e.g. under the
machine's secrets directory, and pass its path in step 7.

---

## 6. Test users (web)

In `https://console.cloud.google.com/auth/audience` of the same project:

1. **Add users**.
2. Type the owner's email and press **Tab** so it becomes a chip.
3. **Save**.
4. Verify the counter reads `1 user (1 test, 0 other)`.

Skipping this step makes login fail with "Access blocked: this app has not completed the
verification process".

---

## 7. Register the client in the CLI

```bash
printf 'Y\n' | gwscli auth setup --oauth_client_file=/path/client_secret.json
```

Expected: `Successfully configured OAuth client credentials`.

`auth setup` is destructive: it logs out previous tokens and asks for `Y` on stdin.

---

## 8. Login

```bash
gwscli auth login gmail calendar people tasks drive docs sheets slides
```

The terminal prints a URL and leaves a listener on `127.0.0.1:<random port>`, with a 5-minute
window.

Open the URL **in a browser on the same machine**:

1. Choose the account.
2. **Continue**.
3. At the "Google hasn't verified this app" screen: **Continue**.
4. **Select all** (27 permissions).
5. **Continue**.

The final page says `Authorization successful!`.

Scopes are incremental: `auth login` accepts whole apps (`gmail`), single commands
(`"drive create_file"`), or nothing (everything). To see what a combination would request
without logging in: `gwscli auth login <args> --print-scope-only`. The 8 apps above map to
exactly 27 scopes — that is the "27 permissions" the consent screen shows.

Verify:

```bash
gwscli auth status
```

Expected: `"auth_method": "oauth2"` and `"has_refresh_token": true`.

From here the CLI refreshes the token on its own. No need to pass tokens by hand.

---

## Real timings

- Create project: 7 s
- Enable the 8 APIs: 4 s
- Web screens (steps 4, 5, 6 and 8): about 5 minutes
- Login with 27 permissions: under 1 minute
