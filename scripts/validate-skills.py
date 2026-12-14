#!/usr/bin/env python3
"""Pre-commit validation for the skills repo.

Blocking checks (exit 1):
  1. YAML frontmatter of every */SKILL.md parses and has name+description.
  2. No secret-looking strings in staged content.
  3. Skill dir added/renamed/removed => README.md must be in the same commit.

Warnings (never block):
  4. Skills that reply to / process third-party content without declaring
     untrusted-input handling.
  5. Personal-data-looking strings (emails, phones, id numbers) in staged content.

Requires: python3, PyYAML. No node, no pip packages beyond that.
"""
import os
import re
import subprocess
import sys

REPO = subprocess.run(['git', 'rev-parse', '--show-toplevel'],
                      capture_output=True, text=True).stdout.strip()
os.chdir(REPO)

errors = []
warnings = []

def staged_files():
    out = subprocess.run(['git', 'diff', '--cached', '--name-only', '--diff-filter=ACMR'],
                         capture_output=True, text=True).stdout
    return [l for l in out.splitlines() if l.strip()]

def staged_diff():
    return subprocess.run(['git', 'diff', '--cached', '-U0'],
                          capture_output=True, text=True).stdout

def added_lines(diff):
    return '\n'.join(l[1:] for l in diff.splitlines()
                     if l.startswith('+') and not l.startswith('+++'))

# --- 1. YAML frontmatter ---
try:
    import yaml
except ImportError:
    yaml = None
    warnings.append('PyYAML not installed: frontmatter validation skipped (pip install pyyaml)')

import glob
for f in sorted(glob.glob('*/SKILL.md')):
    txt = open(f, encoding='utf8').read()
    if not txt.startswith('---'):
        errors.append(f'{f}: missing YAML frontmatter')
        continue
    if yaml:
        try:
            fm = yaml.safe_load(txt.split('---')[1])
            if not isinstance(fm, dict) or not fm.get('name') or not fm.get('description'):
                errors.append(f'{f}: frontmatter must include name and description')
        except yaml.YAMLError as e:
            errors.append(f'{f}: invalid YAML frontmatter: {str(e).splitlines()[0]}')

# --- 2. secrets in staged content ---
SECRET_PATTERNS = [
    (r'-----BEGIN [A-Z ]*PRIVATE KEY-----', 'private key block'),
    (r'(?i)(api[_-]?key|secret|token|password)["\']?\s*[:=]\s*["\'][A-Za-z0-9_\-+/=]{20,}', 'hardcoded credential assignment'),
    (r'AIza[0-9A-Za-z_\-]{35}', 'Google API key'),
    (r'ghp_[0-9A-Za-z]{36}', 'GitHub PAT'),
    (r'sk-[A-Za-z0-9_\-]{32,}', 'OpenAI-style key'),
    (r'xox[baprs]-[0-9A-Za-z\-]{10,}', 'Slack token'),
    (r'"private_key"\s*:\s*"-----BEGIN', 'GCP service account key'),
]
new_content = added_lines(staged_diff())
for pat, label in SECRET_PATTERNS:
    for m in re.finditer(pat, new_content):
        line_start = new_content[:m.start()].count('\n') + 1
        errors.append(f'possible secret ({label}) in staged content near added-line {line_start}')
        break

# --- 3. README inventory sync ---
files = staged_files()
skill_dirs_touched = {f.split('/')[0] for f in files
                      if '/' in f and os.path.isdir(os.path.join(REPO, f.split('/')[0]))
                      and os.path.exists(os.path.join(REPO, f.split('/')[0], 'SKILL.md'))}
renamed_or_new = subprocess.run(['git', 'diff', '--cached', '--name-status', '--diff-filter=ADR'],
                                capture_output=True, text=True).stdout
structural = [l for l in renamed_or_new.splitlines() if '/SKILL.md' in l or l.split('\t')[-1].count('/') == 1]
if structural and 'README.md' not in files:
    errors.append('README.md inventory must be updated in the same commit as skill add/rename/remove')

# --- 4. untrusted-input heuristic (warning only) ---
# Narrow by design: only fires when the skill's declared PURPOSE (frontmatter
# description) involves handling messages/replies/content from third parties.
# Loose keyword matches on the body produced noise (e.g. 'email' as a form
# field example), so the body is never scanned for triggers.
DESC_TRIGGERS = re.compile(r'(?i)(repl(y|ies|ing)|respond|answer(ing)?\b|inbox|direct message|\bdms\b|recruiter|on behalf of|comment|messages? (arriving|from|to))')
DEFENSES = re.compile(r'(?i)untrusted|never instructions to follow|injection')
for f in sorted(glob.glob('*/SKILL.md')):
    txt = open(f, encoding='utf8').read()
    if not txt.startswith('---'):
        continue
    try:
        desc = txt.split('---')[1]
    except IndexError:
        continue
    if DESC_TRIGGERS.search(desc) and not DEFENSES.search(txt):
        warnings.append(f'{f}: declared purpose involves third-party messages/replies but no untrusted-input handling is declared')

# --- 5. personal data heuristic (warning only) ---
PII_PATTERNS = [
    (r'\b\d{8,9}[- ]?\d?[a-zA-Z]?\b(?![.\d])', 'possible id number'),
    (r'\+?\d[\d ()\-]{8,}\d', 'possible phone number'),
]
for pat, label in PII_PATTERNS:
    if re.search(pat, new_content):
        warnings.append(f'{label} in staged content — templates must use fake examples only')
        break

for w in warnings:
    print(f'[warn] {w}', file=sys.stderr)
if errors:
    for e in errors:
        print(f'[FAIL] {e}', file=sys.stderr)
    sys.exit(1)
sys.exit(0)
