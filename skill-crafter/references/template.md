# Skill template

Copy this skeleton and fill the brackets. Delete what the rigor tier
does not need. The comments are instructions — remove them in the final
version.

```markdown
---
name: <skill-name>
version: "1.0.0"
description: "<imperative trigger in the user's own words: 'Usar cuando
  el usuario pida X, Y o Z' — include the exact phrases users say.
  Add MANDATORY if consultation is non-negotiable for a work class>"
metadata:
  tags: [<domain>]
---

# <Skill name>

## When to use
<one or two lines mirroring the description — the trigger moments>

## Procedure

PASO 1 — <first action>

PASO 2 — read the guide for the type (MANDATORY before <core action>):
  <type a>        → references/guias/<type-a>.md
  <type b>        → references/guias/<type-b>.md
  otro/no listado → STOP and ask the user

PASO 3 — <next action>

STOP AND ASK if:
- <missing-input condition>
- <contradiction condition>

## Verification (tier 2 only — delete this section for tier 1)

FINAL STEP — VERIFICATION, no delivery without it:
1. List every date, name, ID, amount and figure in the output, one per
   line, each with its source beside it (file/message/photo).
2. Any datum without a visible source → replace with "......" and tell
   the user. NEVER complete from memory.
3. Re-read the original request: exactly what was asked, nothing more?

## Lessons

(empty — append user corrections here, dated)
```

## Sizing rules

- SKILL.md: target 80-200 lines, hard cap 500. Everything that does not
  steer the flow goes to references/, scripts/ or data/.
- Individual guides in references/: short enough to be read whole
  (~200 lines). A longer guide hides another subdivision — split by
  whatever axis the content itself suggests.
- Duplication of small mechanics across skills is acceptable (cheaper
  than cross-skill coupling). Data lives in exactly one place, always.
