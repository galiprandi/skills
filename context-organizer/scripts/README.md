# context-organizer scripts

Auxiliary tools to keep BEHAVIOR.md in sync with the test suite and to initialize Layer 1 in new repos.

## `compile-behavior.mjs`

Compiles `BEHAVIOR.md` from `test-results.json`.

### Usage

1. Generate the test JSON:
   - **Jest:** `jest --json --outputFile=.context/test-results.json`
   - **Vitest:** `vitest run --reporter=json --outputFile=.context/test-results.json`

2. Run the script:
   ```bash
   node skills/context-organizer/scripts/compile-behavior.mjs
   ```

The script:
- Reads `.context/test-results.json`
- Groups tests by module (`describe`)
- Writes `BEHAVIOR.md` at the repo root

## `pre-commit.sh`

Husky hook to regenerate BEHAVIOR.md automatically on every commit.

### Installation

```bash
cp skills/context-organizer/scripts/pre-commit.sh .husky/pre-commit
chmod +x .husky/pre-commit
```

### What it does

1. Runs tests with the JSON reporter
2. If they pass, runs `compile-behavior.mjs`
3. Stages `BEHAVIOR.md` in the commit

### Requirements

- Husky installed in the repo
- `compile-behavior.mjs` script available
- Tests configured for JSON output

## `init-repo.sh`

Initializes a new repo with the 4 Layer-1 .md files (except BEHAVIOR.md, which is generated via tests).

### Usage

```bash
bash skills/context-organizer/scripts/init-repo.sh
```

### What it does

1. Copies `README.md`, `AGENTS.md`, `DESIGN.md`, `ADR.md` from `templates/` to the repo root if missing
2. Creates the `.context/` directory for `test-results.json`
3. Installs the `pre-commit` hook if Husky is available

### Templates

Templates live in `scripts/templates/`:
- `README.md` — purpose, stack, env, bootstrap
- `AGENTS.md` — consultation matrix, operational constraints
- `DESIGN.md` — tokens, components, states
- `ADR.md` — decision record format

Edit these files to fit your project after initializing.
