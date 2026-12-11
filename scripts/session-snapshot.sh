#!/usr/bin/env bash
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

LOG_FILE="SESSION_LOG.md"
cmd="${1:-refresh}"

quick_log() {
  local prefix="$1"
  shift
  local message="$*"
  if [ -z "$message" ]; then
    echo "Usage: $0 ${prefix,,} \"message\""
    exit 1
  fi
  PREFIX="$prefix" MESSAGE="$message" python3 <<'PY'
import os
import re
from datetime import datetime, timezone

path = "SESSION_LOG.md"
prefix = os.environ["PREFIX"]
message = os.environ["MESSAGE"]
now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
date_today = now.split(" ")[0]

with open(path, "r", encoding="utf-8") as handle:
    content = handle.read()

marker = "## Was wurde in den letzten Sessions gemacht"
if marker not in content:
    raise SystemExit(f"Marker {marker!r} fehlt in {path}")

lines = content.splitlines()
heading_pattern = re.compile(rf"^### {re.escape(date_today)}(?:\s+—.*)?$")
heading_indexes = [i for i, line in enumerate(lines) if heading_pattern.match(line)]
emoji = "✅" if prefix == "DONE" else "📝"
entry = f"- {emoji} {now} — {message}"

if heading_indexes:
    insert_at = heading_indexes[-1] + 1
    while insert_at < len(lines) and (not lines[insert_at] or lines[insert_at].startswith("- ")):
        insert_at += 1
    lines.insert(insert_at, entry)
else:
    marker_index = lines.index(marker)
    lines[marker_index + 1:marker_index + 1] = ["", f"### {date_today} — Quick-Log", "", entry]

with open(path, "w", encoding="utf-8") as handle:
    handle.write("\n".join(lines) + "\n")

print(f"{prefix} eingetragen: {message}")
PY
}

refresh() {
  python3 <<'PY'
import subprocess
from datetime import datetime, timezone

path = "SESSION_LOG.md"

def run(command: str) -> str:
    result = subprocess.run(command, shell=True, text=True, capture_output=True, check=False)
    return result.stdout.rstrip()

def references_snapshot_path(line: str) -> bool:
    if len(line) < 4:
        return False
    return path in {part.strip() for part in line[3:].split(" -> ")}

branch = run("git branch --show-current")
raw_status = run("git status --short")
status_lines = [
    line for line in raw_status.splitlines()
    if not references_snapshot_path(line)
]
status = "\n".join(status_lines) or "(clean working tree, ohne SESSION_LOG.md)"
log_main = run("git log origin/main --oneline -5 2>/dev/null || git log main --oneline -5") or "(no commits)"
tags = run("git tag -l 'backup/*' --sort=-creatordate | head -5") or "(none)"
branches = run("git branch --format='%(refname:short) %(objectname:short)' | head -10") or "(none)"
main_head = log_main.splitlines()[0].split()[0] if log_main != "(no commits)" else "n/a"
now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

snapshot = f"""_Aktualisiert: {now}_

### Production (`main` / `origin/main`)

**HEAD:** `{main_head}`

**Letzte Commits auf main:**
```text
{log_main}
```

**Backup-Tags:**
```text
{tags}
```

**Working Tree:**

`SESSION_LOG.md` wird als selbstreferenzielle Snapshot-Datei nicht aufgeführt.

```text
{status}
```

**Lokale Branches:**
```text
{branches}
```

**Aktueller Branch:** `{branch}`
"""

with open(path, "r", encoding="utf-8") as handle:
    content = handle.read()

start = "<!-- AUTO-SNAPSHOT-START -->"
end = "<!-- AUTO-SNAPSHOT-END -->"
if start not in content or end not in content:
    raise SystemExit("AUTO-SNAPSHOT-Marker fehlen")

before, rest = content.split(start, 1)
_, after = rest.split(end, 1)
with open(path, "w", encoding="utf-8") as handle:
    handle.write(before + start + "\n" + snapshot + end + after)

print(f"Snapshot aktualisiert: {path}")
print(f"Branch: {branch}")
PY
}

case "$cmd" in
  refresh|"") refresh ;;
  note|done)
    shift
    quick_log "${cmd^^}" "$@"
    ;;
  *)
    echo "Usage: $0 [refresh|note|done] [message]"
    exit 1
    ;;
esac
