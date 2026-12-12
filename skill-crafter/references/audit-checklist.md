# Skill audit checklist

Every item is mechanically checkable — answer yes/no with evidence
(line numbers, file sizes), never judgment calls. The audit output is
a REPORT with proposed improvements awaiting user approval. Never
rewrite the audited skill uninvited.

## Routing (does it get invoked?)

- [ ] Does the description contain words users actually say when asking
  for this task? (compare against real user messages if available)
- [ ] Is the description task-shaped ("usar cuando el usuario pida X")
  rather than topic-shaped ("information about X")?
- [ ] Is it single-purpose? Count the "and also" clauses in the
  description — more than one means candidates for splitting.
- [ ] If consultation is non-negotiable for a work class, does it say
  MANDATORY/OBLIGATORIO explicitly?

## Proportions (is it loadable and focused?)

- [ ] SKILL.md line count: over 500 = fail; over 200 = justify or split.
- [ ] Does inline content belong elsewhere? Flag sections that are
  reference data, catalogs or doctrine rather than procedure.
- [ ] Do individual references exceed ~200 lines? (hidden subdivisions)
- [ ] Is data centralized in one file while mechanics duplicate cleanly,
  or are there divergent copies of the same data?

## Execution design (does the flow force correct behavior?)

- [ ] Does every branch-by-type have an explicit routing table with
  exact file paths, or does the model have to infer what to read?
- [ ] Does the routing table have a fallback row ("otro → preguntar")?
- [ ] Are stop-and-ask conditions enumerated explicitly, or absent?
- [ ] Are read steps ordered ("PASO N — leer X antes de Y") rather than
  offered ("X is available if needed")?

## Verification (tier 2 skills only)

- [ ] Is there a final verification step for outputs with hard data?
- [ ] Does it require item-by-item listing with sources, producing
  visible output — or is it a vague "verify before delivering"?
- [ ] Does it mandate "......" or equivalent for sourceless data?

## Calculations

- [ ] Do procedures with money/percentages/dates forbid mental
  arithmetic and route computation to python/bash?
- [ ] Do recurring calculations have permanent scripts in scripts/?
- [ ] Do coefficient-bearing scripts print a validity date?

## Contradictions (legacy skills especially)

- [ ] Are there contradictory statements about the same subject? (dated
  corrections often contradict earlier rules — search for repeated topics)
- [ ] If a correction superseded an earlier rule, is the resolution
  documented inline, or does the losing rule still live somewhere?

## Memory

- [ ] Is there a Lessons section receiving dated user corrections?
- [ ] Are lessons embedded as procedure mechanics, or do they contradict
  the procedure they live in? (contradiction = the capture failed)

## Report format

```
SKILL: <name> — score: <passed>/<total>
CRITICAL FAILURES: <items affecting invocation or data correctness>
PROPOSED CHANGES: <numbered, concrete, awaiting user approval>
```
