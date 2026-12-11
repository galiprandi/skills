#!/usr/bin/env bash
# Initializes a repo with the 4 Layer-1 .md files (except BEHAVIOR.md, which is generated via tests)
# Usage: bash skills/context-organizer/scripts/init-repo.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATES_DIR="$SCRIPT_DIR/templates"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../../.." && pwd)"

echo "📁 Initializing Layer 1 in: $REPO_ROOT"

# Copy templates if missing
for file in README.md AGENTS.md DESIGN.md ADR.md; do
  if [ ! -f "$REPO_ROOT/$file" ]; then
    echo "✨ Creating $file"
    cp "$TEMPLATES_DIR/$file" "$REPO_ROOT/$file"
  else
    echo "⏭️  $file already exists, skipping"
  fi
done

# Create .context/ if missing
if [ ! -d "$REPO_ROOT/.context" ]; then
  echo "📂 Creating .context/"
  mkdir -p "$REPO_ROOT/.context"
  echo "# Directory for context-organizer artifacts" > "$REPO_ROOT/.context/.gitkeep"
else
  echo "⏭️  .context/ already exists, skipping"
fi

# Install pre-commit hook if husky is installed
if [ -d "$REPO_ROOT/.husky" ]; then
  echo "🪝 Installing pre-commit hook"
  cp "$SCRIPT_DIR/pre-commit.sh" "$REPO_ROOT/.husky/pre-commit"
  chmod +x "$REPO_ROOT/.husky/pre-commit"
else
  echo "⚠️  Husky not installed, skipping pre-commit hook"
fi

echo "✅ Layer 1 initialized. Edit the .md files to fit your project."
