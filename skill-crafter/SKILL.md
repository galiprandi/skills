---
name: skill-crafter
version: "1.0.0"
description: "MANDATORY before creating, modifying, splitting or auditing any skill. How to build skills that actually get invoked and followed: description as routing signal, bootloader pattern, rigor proportional to data criticality, verification with traceable output. Also use to audit and improve existing skills."
metadata:
  author: galiprandi
  tags: [skills, meta, quality, authoring]
  scope: repo-local
---

# Skill Crafter: how to build skills that work

A skill fails in two ways: the model never invokes it (routing failure)
or invokes it and doesn't follow it (execution failure). Both are
preventable by design. This skill encodes that design.

## When to use

Before creating, modifying, splitting or auditing ANY skill. No
exceptions: even a small edit to an existing skill can break its
routing or its proportions.

## The six principles

1. **Invocation is the bottleneck.** A perfect skill never invoked is
   worth nothing. Everything else is secondary to being found.
2. **The description is the gate.** It is the only text the model reads
   when deciding whether to invoke. Write it for retrieval, not for
   humans.
3. **Procedures get followed, principles get diluted.** A numbered step
   executes; an abstract exhortation evaporates under context pressure.
4. **A skill is a bootloader.** Its job is not to contain knowledge but
   to seize the flow at the right moment and force reads of exactly what
   the task needs.
5. **Rigor scales with the cost of being wrong.** Hard data (money,
   dates, names, legal content) demands verification machinery. Simple
   operational routines demand clarity, not ceremony.
6. **Some knowledge must never depend on invocation.** Cross-cutting
   rules that must ALWAYS apply belong in AGENTS.md (always-on channel),
   not in any skill. Compaction erases invocable content; AGENTS.md
   survives.

## Anatomy

```
<skill-name>/
├── SKILL.md       # the procedure spine. Target 80-200 lines, hard cap 500
├── references/    # knowledge loaded only when a step orders it
├── scripts/       # deterministic operations (calculations, validators)
└── data/          # pure lookup tables (rates, contacts, catalogs)
```

## Description engineering: the routing layer

The model matches the description against the user's request. Rules:

- **Use the user's words.** If users say "liquidá sellos", the
  description must contain that phrase family, not internal jargon.
  Write it in the language the user actually speaks.
- **Task-shaped, not topic-shaped.** "Usar cuando el usuario pida X,
  Y o Z" beats "information about X". Name the triggering moment.
- **Imperative when mandatory.** If a skill must be consulted before a
  class of work, say so: "MANDATORY before drafting legal documents".
- **One skill, one job.** If the description needs "and also" twice,
  it is two skills. Single-purpose skills have precise descriptions;
  precise descriptions get invoked.

## The procedure spine: how to write SKILL.md

Structure every procedure as numbered steps with three mechanisms:

**1. Explicit read steps (the routing table).** When the skill branches
by type, embed the lookup literally — never make the model infer it:

```
PASO 2 — read the guide for the document type (MANDATORY before drafting):
  compraventa      → references/guias/compraventa.md
  locación         → references/guias/locacion.md
  otro/no listado  → STOP and ask the user
```

The fallback row matters: it makes the table exhaustive and prevents
improvisation.

**2. Stop-and-ask gates.** Enumerate the exact conditions where the
model must halt and ask instead of filling the gap:

```
STOP AND ASK if:
- a required input is not in any accessible source
- the request contradicts a recorded lesson or model document
```

**3. Verification as final step — when rigor applies.** See below.

## Rigor tiers: proportional, not uniform

Classify the skill's output before writing it:

**Tier 1 — operational routines** (triaging mail, fetching data,
navigating a portal). No hard data authored. Procedure + gates suffice.
No verification ceremony: the output is the action itself.

**Tier 2 — content with hard data** (documents, quotes, calculations,
anything with dates/names/amounts/numbers). Attention: a skill is tier 2
whenever its output carries hard data TO someone — even if the procedure
itself feels operational. A quote produced by a portal wizard is still
tier 2: the numbers reach a client. Mandatory final step:

```
FINAL STEP — VERIFICATION, no delivery without it:
1. List every date, name, ID number, amount and figure in the output,
   one per line, each with its source beside it (file/message/photo).
2. Any datum without a visible source → replace with "......" and
   tell the user. NEVER complete from memory.
3. Re-read the original request: did I do exactly what was asked,
   nothing more, nothing less?
```

The verification must produce visible output (the list). "Verified"
as a mental claim is not verification.

## Calculations: the three rules

1. **Never mental arithmetic** for money, percentages/rates or
   dates/deadlines. The model decides WHAT to compute; python or bash
   decides HOW MUCH. No discretion: these three categories always.
2. **Recurring calculations become permanent scripts** in the skill's
   `scripts/` folder, with coefficients baked in. When computing the
   same thing in different contexts for the second time, PROPOSE the
   script to the user — never create it uninvited.
3. **Scripts with coefficients carry a validity date** and print it on
   every run ("rates current as of YYYY-MM-DD — verify if >30 days
   old"). Stale coefficients failing with authority are worse than
   no script.

## Where knowledge lives: the boundary rule

- **AGENTS.md** — the 5-8 lines that must apply to EVERY task, always.
  Anti-invention rules, scope discipline, jurisdictional caution. Never
  procedures, never data.
- **The skill** — procedures, steps, gates, verification.
- **references/** — deep knowledge, models, doctrine, format specs.
- **data/ and scripts/** — lookups and deterministic operations.

If a rule is cross-cutting and critical, it goes in AGENTS.md AND is
embedded as mechanics inside relevant procedures. Duplication of
mechanics across a few skills is cheap; divergent copies of data are
not — centralize data, duplicate mechanics.

## Creating a skill: the process

1. Identify the user phrases that trigger the task — real words from
   real requests, not invented ones.
2. Classify the rigor tier.
3. Write the description first, test it against the phrases.
4. Write the spine: steps, routing table, gates, verification if tier 2.
5. Move everything non-procedural to references/scripts/data.
6. Read `references/template.md` for the skeleton.
7. End SKILL.md with a `## Lessons` section — empty. User corrections
   get appended there, dated. The capture mechanism is part of the design.

## Splitting or auditing legacy skills: contradictions

Monolithic skills accumulate dated corrections that contradict earlier
rules. When splitting or auditing, actively hunt them: contradictory
statements about the same subject are common. Resolution rule: the newer
dated user correction wins. Document the resolution inline where the
corrected rule lives ("this replaces the earlier rule that said X") —
otherwise the loser survives in some reference and resurfaces. Related:
when several legacy rules overlap, distill them into fewer lines —
concatenating overlapping rules breeds dilution, not reinforcement.

## Auditing an existing skill

Use `references/audit-checklist.md` — every item is mechanically
checkable (yes/no), never judgment calls. The output of an audit is a
REPORT with proposed improvements awaiting user approval. Never rewrite
someone's skill uninvited: an audit that applies itself violates the
same rule it enforces.

## Lessons

(empty — append user corrections here, dated)
