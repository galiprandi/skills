# AGENTS.md

## Documentation Consultation Matrix
- To understand architecture constraints before coding: always consult `ADR.md`
- To ensure aesthetic consistency and reusability of visual components: consult and update `DESIGN.md`
- To validate impact on existing business logic: consult and sync `BEHAVIOR.md`
- For stack or bootstrap questions: consult `README.md`

## Local Operational Constraints
- External libraries not listed in package.json are forbidden without prior approval via ADR.
- Every logic change must include its unit test validating the business rule.
- `context-organizer` runs on pre-commit and maintains `BEHAVIOR.md` automatically.

## Available Skills/Tools
- `context-organizer`: Tool to keep context documents organized and up to date.
- <list of skills and tools available in the repo>
