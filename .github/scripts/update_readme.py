"""Update dynamic sections in README.md from Git repository metadata."""

from __future__ import annotations

import re
import subprocess
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
README_PATH = ROOT / "README.md"
IGNORED_DIRS = {".git", "__pycache__", "node_modules", ".venv", "venv"}


def run_git(args: list[str]) -> str:
    """Run a git command in the repository root and return stripped stdout."""
    result = subprocess.run(
        ["git", *args],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode != 0:
        return ""
    return result.stdout.strip()


def replace_section(content: str, tag: str, body: str) -> str:
    """Replace the content between <!-- TAG:START --> and <!-- TAG:END -->."""
    start_marker = f"<!-- {tag}:START -->"
    end_marker = f"<!-- {tag}:END -->"
    pattern = re.compile(
        rf"({re.escape(start_marker)}\r?\n).*?(\r?\n{re.escape(end_marker)})",
        re.DOTALL,
    )
    if not pattern.search(content):
        return content
    return pattern.sub(rf"\g<1>{body}\g<2>", content, count=1)


def build_status_section() -> str:
    """Build repository summary metrics."""
    commit_count = run_git(["rev-list", "--count", "HEAD"]) or "0"
    last_commit = run_git(["log", "-1", "--format=%h — %s (%an, %ad)", "--date=short"])
    tracked_files = run_git(["ls-files"])
    file_list = [line for line in tracked_files.splitlines() if line.strip()]
    now_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    ext_counts: Counter[str] = Counter()
    for rel_path in file_list:
        suffix = Path(rel_path).suffix.lower() or "(no ext)"
        ext_counts[suffix] += 1

    top_exts = ", ".join(f"`{ext}` ({count})" for ext, count in ext_counts.most_common(5))
    lines = [
        f"- **Last Updated:** {now_utc}",
        f"- **Total Commits:** {commit_count}",
        f"- **Tracked Files:** {len(file_list)}",
    ]
    if last_commit:
        lines.append(f"- **Latest Commit:** {last_commit}")
    if top_exts:
        lines.append(f"- **Top File Types:** {top_exts}")
    return "\n".join(lines)


def build_tree_section(max_depth: int = 3) -> str:
    """Build a compact ASCII directory tree of the repository."""
    lines = ["```text", "."]

    def walk(directory: Path, prefix: str, depth: int) -> None:
        if depth > max_depth:
            return
        entries = sorted(
            (p for p in directory.iterdir() if p.name not in IGNORED_DIRS),
            key=lambda p: (not p.is_dir(), p.name.lower()),
        )
        for index, entry in enumerate(entries):
            is_last = index == len(entries) - 1
            connector = "└── " if is_last else "├── "
            suffix = "/" if entry.is_dir() else ""
            lines.append(f"{prefix}{connector}{entry.name}{suffix}")
            if entry.is_dir():
                extension = "    " if is_last else "│   "
                walk(entry, prefix + extension, depth + 1)

    walk(ROOT, "", 1)
    lines.append("```")
    return "\n".join(lines)


def build_commits_section(limit: int = 10) -> str:
    """Build a markdown table of recent commits."""
    raw = run_git(
        ["log", f"-n{limit}", "--format=%h|%ad|%an|%s", "--date=short"]
    )
    if not raw:
        return "No commits yet."

    rows = [
        "| Commit | Date | Author | Message |",
        "| --- | --- | --- | --- |",
    ]
    for line in raw.splitlines():
        parts = line.split("|", 3)
        if len(parts) != 4:
            continue
        sha, date_str, author, message = parts
        safe_msg = message.replace("|", "\\|")
        rows.append(f"| `{sha}` | {date_str} | {author} | {safe_msg} |")
    return "\n".join(rows)


def main() -> int:
    if not README_PATH.exists():
        raise FileNotFoundError(f"README not found at {README_PATH}")

    original = README_PATH.read_text(encoding="utf-8")
    updated = replace_section(original, "AUTO-STATUS", build_status_section())
    updated = replace_section(updated, "AUTO-TREE", build_tree_section())
    updated = replace_section(updated, "AUTO-COMMITS", build_commits_section())

    if updated != original:
        README_PATH.write_text(updated, encoding="utf-8")
        print("README.md updated.")
    else:
        print("README.md is already up to date.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
