#!/bin/sh
# Starts the simulator and opens it in the browser.

cd "$(dirname "$0")" || exit 1
PATH="$HOME/.bun/bin:$PATH"

if ! command -v bun >/dev/null 2>&1; then
  echo "The simulator needs Bun. Install it with this command:"
  echo
  echo "  curl -fsSL https://bun.sh/install | bash"
  echo
  echo "Then start the simulator again."
  exit 1
fi

bun install --frozen-lockfile && bun run dev --open
