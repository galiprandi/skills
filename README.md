# AI Skills by galiprandi

Reusable skills for AI agents: browser and device automation, personal-assistant data management, media extraction, voice output, and agent workflow discipline.

[![skills.sh](https://skills.sh/b/galiprandi/skills)](https://skills.sh/galiprandi/skills)

## Installation

Requires Node.js 22.20 or later.

Install one skill into the current project:

```bash
npx skills add galiprandi/skills --skill <skill-name>
```

Install one skill globally:

```bash
npx skills add galiprandi/skills --skill <skill-name> -g
```

Install one skill for a specific agent:

```bash
npx skills add galiprandi/skills --skill <skill-name> -a <agent-name>
```

Install one skill from its direct repository path:

```bash
npx skills add https://github.com/galiprandi/skills/tree/main/<skill-name>
```

List available skills without installing:

```bash
npx skills add galiprandi/skills --list
```

Choose skills interactively:

```bash
npx skills add galiprandi/skills
```

Update installed skills:

```bash
npx skills update
```

Avoid installing every skill blindly: some are environment-specific and require private infrastructure, credentials, devices, or MCP servers.

## Choose quickly

- **Web or Android automation:** `browser-automation`, `android-automation`
- **Google suite shell access:** `google-workspace-cli` (prefer it over browser automation for Gmail, Calendar, contacts, tasks, and Drive when a shell is available)
- **Personal-assistant data and memory:** `assistant`, `agent-desk`, `acp-connector`
- **Media extraction and audio output:** `media-to-text`, `tts`
- **Agent self-maintenance:** `self-reflex`, `self-reflection`, `context-organizer`, `skill-crafter`
- **Writing and domain knowledge:** `like-me`, `litellm-sources`, `react-tools`
- **Human-in-the-loop machine access:** `remote-desktop`
- **Reactive wake on OS notifications (bot pods):** `desktop-notification-listener`
- **Job search:** `job-matching` (fit scoring + dedupe), `interview-coach` (interview prep)

## Skills inventory

| Skill | Use when | Requires | Audience |
|---|---|---|---|
| `acp-connector` | Scheduling follow-ups, snoozed checks, or recurring jobs through the acp-connector bridge | acp-connector MCP environment | Environment-specific |
| `agent-desk` | Managing tasks, events, sessions, and relationships in agent-desk | agent-desk deployment, `browser-automation` | Environment-specific |
| `android-automation` | Controlling Android apps or devices through adb | adb, Android device or emulator | General |
| `assistant` | Managing people/contact data with exhaustive Google Contacts field coverage, relationship direction, CSV fallback templates, deduplication, and write-safety rules | Google account or local CSV; `browser-automation` for UI work | Personal assistants/bots |
| `self-reflex` | Self-learning loop: capturing successful procedures and procedural corrections as verified skills, preferring edits over new files | Existing agent workflow worth preserving | Meta/agent maintenance |
| `browser-automation` | Automating authenticated web apps in a real browser | Node.js, Chrome, `agent-browser` | General |
| `context-organizer` | Maintaining repository context files and behavior documentation | Repository with docs/tests | Opinionated/general |
| `desktop-notification-listener` | Waking the agent on OS notifications with sender + text (Chrome, libnotify, any D-Bus notifier) — works even with site tabs closed via service workers | Session D-Bus, Node.js, a Chrome launcher you control, acp-connector | Environment-specific |
| `google-workspace-cli` | Reading and writing Gmail, Calendar, People, Tasks, Drive, Docs, Sheets and Slides from the shell with the official Google Workspace CLI; includes project, API, OAuth client, and login setup | `gwscli`, `gcloud`, a browser for the required Google web consent steps | General, Google suite users |
| `interview-coach` | Preparing for a specific interview: cited company/role briefing, question pack mapped to JD requirements, STAR story bank from real CV evidence, logistics checklist | Web access for research; candidate profile/CV data | Job seekers, recruiters |
| `job-matching` | Scoring JDs against a profile with per-requirement met/partial/gap evidence, and deduplicating application pipelines by company+role | Node.js for the helper scripts | Job seekers, recruiters |
| `like-me` | Writing in Germán's public voice across professional messages, LinkedIn posts, long-form content, casual chats, PR comments, and concise agent replies | No external service | Personal voice/public-safe |
| `litellm-sources` | Answering LiteLLM questions only from current official sources | Network access to LiteLLM sources | Specialized |
| `media-to-text` | Converting images, audio, video, and PDFs into text | Groq/Gemini API access; local PDF tools when available | General, key-dependent |
| `react-tools` | Using `@galiprandi/react-tools` components and hooks correctly | React project using that library | General |
| `remote-desktop` | Letting a human temporarily control the machine for login, captcha, or visual inspection | Remote desktop/tunnel setup | Environment-specific |
| `skill-crafter` | Creating, modifying, splitting or auditing skills: description as routing signal, bootloader pattern, rigor proportional to criticality | None beyond the target repo | Meta/agent maintenance |
| `self-reflection` | Detecting drift in the agent's own memory: contradictions, stale assumptions, unpersisted rejections, duplicate or broken skills | Agent home repo with memory layers | Meta/agent maintenance |
| `tts` | Converting text or digests into speech audio | `edge-tts` | General |

## How this repository is organized

- Each skill lives in a root-level directory named after the skill.
- `<skill>/SKILL.md` is the agent-facing entrypoint.
- `references/` contains detailed optional documentation.
- `templates/` contains schemas or copyable artifacts.
- `scripts/` contains executable support code when needed.
- `sites/` contains site-specific browser automation guides.

The README is only the discovery and installation index. Operational behavior belongs in each `SKILL.md`.

## Contributing: pre-commit validation

Hooks are managed with husky. Run once per clone:

```bash
npm install
```

The pre-commit hook (`.husky/pre-commit`) blocks commits with invalid SKILL.md YAML frontmatter, staged secrets, or a skill add/rename/remove without the README inventory update, and warns on missing untrusted-input handling or personal data patterns. Requires node, python3 + PyYAML.

## Security and privacy

- Do not commit secrets, credentials, browser profiles, downloads, or real personal data.
- Templates must contain schemas or clearly fake examples only.
- Browser automation may operate authenticated sessions; verify account identity before acting.
- Environment-specific skills can expose private infrastructure or workflows. Install them only in the environment they were designed for.
- Pull requests are scanned by SkillSpector for prompt-injection, data-exfiltration, and supply-chain risks.

## Contributing

- Keep one skill per directory.
- Keep `SKILL.md` concise and information-dense; move detail to `references/`.
- Update this inventory whenever a skill is added, renamed, removed, or changes purpose.
- Do not duplicate browser/UI mechanics outside `browser-automation`; reference it instead.
- Run relevant validation or smoke checks before submitting changes.

## License

MIT License. See [LICENSE](LICENSE).
