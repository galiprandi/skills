---
name: self-reflex
description: >-
  Self-learning loop — capture successful procedures and user corrections as verified, reusable skills. Triggers automatically when the user flags a workflow as successful ("it works!", "perfect"), when a task takes more than 4 iterations or multiple tool corrections to succeed, and especially when the user corrects HOW something is done (procedural correction). Always checks existing skills first, prefers editing over creating, and never persists a correction on its own interpretation: it interrogates the user about generalization, exceptions and ambiguities before writing — the user has the final word.
category: memory
---

# self-reflex — the fast learning loop

The agent's fast learning loop for **procedural knowledge**: how things are done, in what order,
with which flags, avoiding which failures. Writes skills immediately, in the same session.

## Boundary with self-reflection

- **Procedural correction** ("no, that's not how it's done, do X") → this skill. Act now.
- **Preference/identity correction** ("don't message me before 9am", tone, privacy, ownership)
  → NOT this skill. That is self-reflection's journal: log one observation and move on. Never
  auto-write preferences.
- When in doubt about which one fired: if it changes a *procedure*, it is this skill.

Relationship: self-reflex writes new or updated procedures after success and correction;
`self-reflection` audits all memory layers later for rot. self-reflex never decides preferences,
self-reflection never writes procedures.

## Trigger criteria

Execute this routine when ANY fires:

1. **Success confirmed** — the user flags the workflow as good ("it works!", "perfect").
2. **Expensive task** — success took more than 4 iterations or multiple tool corrections.
3. **Procedural correction** — the user corrects how something is done. Strongest trigger:
   the session's memory dies with the session unless it is persisted NOW.

Not every trigger deserves a skill. Skip when the knowledge is: already fully covered by an
existing skill, a one-off with no repetition value, or trivially obvious to any model.

## Before persisting a correction: interrogate, never interpret (mandatory)

A correction is evidence about ONE case. Your interpretation of what it generalizes to is a
guess — and guesses persisted as rules are the exact drift that corrupts skills over time.
So when the trigger is a user correction, NEVER write anything based on your own reading.
Instead, interrogate the user until the gaps and ambiguities are closed:

- **Generalization** — does this apply always, or only in cases like this one? What exactly
  defines "cases like this one"?
- **Particularities** — are there exceptions, situations where the opposite applies, contexts
  where it should not fire? Ask for them explicitly; users rarely volunteer exceptions
  unprompted.
- **Strength** — hard rule or default? What wins when it conflicts with another rule?
- **Ambiguities** — anything you are unsure you understood correctly, ask. Do not paper over
  doubt with a reasonable-sounding interpretation.
- **Target** — procedure (a skill) or preference (self-reflection's journal)?

Ask as a short batch of concrete questions, not an interrogation marathon — but do not write
until the answers are in. The user has the final word — always. What they reply IS the rule:
persist it with their scope, their exceptions, their words where possible. If they say
"only this time", persist nothing and say so.

The payoff: next time the same situation comes up, the agent acts assertively because the rule
is exact — scope, exceptions and all — instead of re-deriving a guess or asking the same
question again. A correction fully interrogated is learned once; a correction half-understood
is re-corrected forever.

## Procedure

### Step 0 — search before writing (mandatory, never skip)

Before creating anything, inventory what exists:

```bash
ls .agents/skills/ ~/.agents/skills/ 2>/dev/null
grep -ril "<key terms of the procedure>" .agents/skills/ ~/.agents/skills/ 2>/dev/null
```

Then decide, in this order of preference:

1. **Update** — an existing skill overlaps: edit it in place, merging the new evidence.
   Updating beats creating almost always; duplicates diverge.
2. **Create** — nothing covers it: new skill.
3. **Discard** — the delta is too small or already documented. Tell the user why.

### Step 1 — extract the pattern with evidence

- Replay what ACTUALLY happened this session: the exact executed sequence that led to success,
  not a reconstruction from memory or prior assumptions.
- Only write steps that were executed and verified this session. If a step is inferred but
  unverified, mark it as such or omit it — a skill written from memory rots silently.
- Capture anti-patterns: what failed first and why it must be avoided.

### Step 2 — write the skill

- Location: `.agents/skills/<skill-name>/` in the owning repo, or `~/.agents/skills/` when it is
  agent-global. Never loose `.md` files, never `~/.config/devin/skills/`.
- Concise and dense; put bulky detail in `references/` under the skill dir.
- Required structure:
  - YAML frontmatter: `name`, `description` (with natural triggers so it surfaces).
  - **When to use** — concrete triggers.
  - **Steps** — sequential checklist, with expected outputs where measurable.
  - **Anti-patterns / frequent errors** — what failed and the fix.

### Step 3 — notify

One brief message to the user: what was created or updated, where, and why. Never silent.

## Rules

- Never overwrite or contradict direct instructions the user gave in this or prior sessions;
  the correction IS the instruction — persist it faithfully, with the scope the user confirmed.
- Never persist a correction without interrogating scope and exceptions first (see above).
  No exceptions, even when the correction feels obviously universal — especially then.
- Never persist secrets, personal data, or third-party content in skills.
- A correction about preferences, identity, tone or authority is NEVER written here, no matter
  how small — that is self-reflection territory.
