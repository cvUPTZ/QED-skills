#!/usr/bin/env python3
"""
QED Automatic Anti-Slop UI & Copy Guard (Antigravity PreToolUse Hook + CLI Scanner)

Runs automatically BEFORE every `edit_file` / `write_file` call on UI components
(`src/components/*.tsx`, `src/App.tsx`). Blocks any edit that introduces:
  1. Coded / developer jargon in visible UI text (JSON, Steps, Pre-flight, QA Gate,
     server/data/, .json, Draft/Published English parentheticals, version strings v1/v2/v5)
  2. AI-smell filler / marketing / preachy disclaimer prose
  3. Decorative AI card bloat (rounded-2xl/3xl, shadow-lg/xl/2xl, violet/purple/indigo slop)

Hook contract: reads JSON from stdin, writes {"decision": "allow"|"deny", "reason": "..."} to stdout.
CLI mode: `python scripts/anti_slop_guard.py --scan <file1> <file2> ...`
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import List, Tuple

UI_FILE_RE = re.compile(r"(?:^|[\\/])src[\\/](?:components[\\/].+\.tsx|App\.tsx)$", re.I)

# Patterns that must NEVER appear in new/edited UI component copy or styling
FORBIDDEN_PATTERNS: List[Tuple[str, re.Pattern[str], str]] = [
    (
        "CODED_PATH_IN_UI",
        re.compile(r"server/data/|diagnostic_runner\.json|Upstash Redis", re.I),
        "Never expose internal file paths or storage backend names (server/data/, .json, Upstash Redis) in UI.",
    ),
    (
        "CODED_ENGLISH_JARGON_IN_ARABIC_UI",
        re.compile(
            r"\(\s*(?:QA Gate|Pre-flight|Preflight|Steps|JSON|Draft|Published|Triage Queue|ONPS|Reality Layers|Publication Lifecycle)\s*\)"
        ),
        "Remove parenthetical English/coded jargon like (QA Gate), (Steps), (JSON), (Pre-flight), (Draft), (Published).",
    ),
    (
        "AI_FILLER_PROSE",
        re.compile(r"مصدر الحقيقة الوحيد|حياد علمي:|مدعوم بالذكاء|بطريقة ذكية واحترافية"),
        "Remove preachy AI filler/disclaimer/marketing sentences from UI.",
    ),
    (
        "VERSION_STRING_IN_UI",
        re.compile(r"\{data\.datasetMeta\.kbVersion\}|\{data\.datasetMeta\.examsVersion\}|\bKB-Master|\bK12-Unified"),
        "Do not display internal dataset/KB version strings in user-facing UI.",
    ),
    (
        "AI_SLOP_CARD_DECORATION",
        re.compile(r"\b(?:rounded-2xl|rounded-3xl|shadow-lg|shadow-xl|shadow-2xl|bg-purple-|bg-violet-|bg-indigo-)\b"),
        "No decorative rounded-2xl/3xl cards, heavy drop shadows, or violet/indigo AI slop classes. Use flat 1px hairlines.",
    ),
]


def scan_text(text: str) -> List[str]:
    hits: List[str] = []
    for code, pat, msg in FORBIDDEN_PATTERNS:
        m = pat.search(text)
        if m:
            hits.append(f"[{code}] matched '{m.group(0)}' -> {msg}")
    return hits


def run_cli(files: List[str]) -> int:
    total_hits = 0
    for f in files:
        p = Path(f)
        if not p.exists():
            continue
        content = p.read_text(encoding="utf-8", errors="ignore")
        hits = scan_text(content)
        if hits:
            total_hits += len(hits)
            print(f"FAIL {f}:")
            for h in hits:
                print(f"  {h}")
        else:
            print(f"PASS {f}")
    return 1 if total_hits > 0 else 0


def run_hook() -> int:
    try:
        raw = sys.stdin.read()
        if not raw.strip():
            print(json.dumps({"decision": "allow"}))
            return 0
        payload = json.loads(raw)
    except Exception:
        print(json.dumps({"decision": "allow"}))
        return 0

    tool_call = payload.get("toolCall") or {}
    args = tool_call.get("args") or {}
    target_path = str(args.get("Path") or "")

    if not UI_FILE_RE.search(target_path):
        print(json.dumps({"decision": "allow"}))
        return 0

    # Extract only the newly written / replacement text being introduced
    chunks: List[str] = []
    if isinstance(args.get("Content"), str):
        chunks.append(args["Content"])
    if isinstance(args.get("Replacement"), str):
        chunks.append(args["Replacement"])
    if isinstance(args.get("Edits"), list):
        for e in args["Edits"]:
            if isinstance(e, dict) and isinstance(e.get("Replacement"), str):
                chunks.append(e["Replacement"])

    combined = "\n".join(chunks)
    hits = scan_text(combined)
    if hits:
        reason = (
            "ANTI-SLOP GUARD BLOCKED THIS UI EDIT. Fix before writing:\n"
            + "\n".join(f"- {h}" for h in hits)
            + "\nDesign rule: flat hairline layout, zero cards/nested cards, zero coded/English parentheticals, zero version strings, zero filler paragraphs, minimal restrained buttons."
        )
        print(json.dumps({"decision": "deny", "reason": reason}, ensure_ascii=False))
        return 0

    print(json.dumps({"decision": "allow"}))
    return 0


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "--scan":
        sys.exit(run_cli(sys.argv[2:]))
    sys.exit(run_hook())
