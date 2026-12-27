#!/usr/bin/env python3
"""
QED Automatic Diagnostic Pedagogy & Math Integrity Guard.
Runs automatically via .agents/hooks.json before edits to diagnostic banks,
and can be invoked manually with:
  python scripts/diagnostic_pedagogy_guard.py --scan [--track 2AS-SCI]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BANK_PATH = ROOT / "server" / "data" / "diagnostic_runner.json"

PARTS_RE = re.compile(
    r"ج\s*1\s*:.*ج\s*2\s*:|الجزء\s*(?:الأول|1)\s*:.*الجزء\s*(?:الثاني|2)\s*:",
    re.S,
)
LATEX_SPAN_RE = re.compile(r"\$\$[\s\S]+?\$\$|\$[^$\n]+?\$")
NUMBERED_SUBQ_RE = re.compile(r"(?:^|[\s،.\n])([1-9])\s*[\)\.]")
FIG_MENTION_RE = re.compile(
    r"التمثيل البياني|\(C_?f\)|الشكل المقابل|الشكل المرفق|المنحنى البياني|البيان المقابل"
)
VECTOR_CONTEXT_RE = re.compile(r"مرجّ?ح|شعاع|الأشعة|الشعاع|الانسحاب|الطويلة|\|\|")
BARE_VECTOR_RE = re.compile(
    r"(?<!\\vec\{)(?<!\\overrightarrow\{)(?<!\w)(?:\d\s*)?[A-Z]{2}\s*[\+\-=]\s*(?:\d\s*)?[A-Z]{2}"
)
NORM_BARE_VECTOR_RE = re.compile(r"\|\|[^|]*(?<!\\vec\{)(?<!\\overrightarrow\{)\b\d?[A-Z]{2}\b[^|]*\|\|")


def audit_step(st: dict) -> list[tuple[str, str]]:
    """Return list of (code, detail) blockers for a single diagnostic bank step."""
    issues: list[tuple[str, str]] = []
    gate = st.get("qaGate", "draft")
    if gate not in ("published", "approved"):
        return issues

    stmt = (st.get("statementAr") or "").strip()
    ans = (st.get("expectedAnswerAr") or "").strip()

    # 1. Multi-part exam dump (ج1: ... ج2:)
    if PARTS_RE.search(stmt):
        issues.append(("COMPOUND_MULTI_PART", "يدمج جزأين (ج1 و ج2) في بند تشخيصي واحد"))

    # 2. Chained numbered exam questions (3+ numbered parts in one diagnostic item)
    # Strip LaTeX math spans so algebraic factors like (x - 1)(x - 3)/(x - 2)^2 don't falsely match "1)", "2)", "3)"
    stmt_prose = LATEX_SPAN_RE.sub(" ", stmt)
    nums = set(NUMBERED_SUBQ_RE.findall(stmt_prose))
    if len(nums) >= 3:
        issues.append(
            (
                "COMPOUND_EXAM_NOT_DIAGNOSTIC",
                f"تمرين فرض مركّب ({len(nums)} أسئلة متسلسلة في بند واحد بدل سؤال تشخيصي ذري)",
            )
        )

    # 3. Vector / barycenter expressions missing vector arrows
    if VECTOR_CONTEXT_RE.search(stmt):
        if (BARE_VECTOR_RE.search(stmt) or NORM_BARE_VECTOR_RE.search(stmt)) and (
            "\\vec" not in stmt and "\\overrightarrow" not in stmt and "→" not in stmt
        ):
            issues.append(
                (
                    "VECTOR_MISSING_ARROW",
                    "عبارات أشعة/مرجّح بدون أسهم أشعة (مثل 3AI + 2IC = 0 بدل \\vec{AI})",
                )
            )

    # 4. References a graph/figure with no figure flag
    if FIG_MENTION_RE.search(stmt) and not st.get("hasFigure"):
        issues.append(("MISSING_FIGURE_IN_PUBLISHED", "يشير إلى رسم/منحنى غير مرفق"))

    # 5. Equation antecedent terminology error
    if "السابقتان" in ans and "معادلة" in stmt:
        issues.append(("TERMINOLOGY_ERROR", "استعمال «السابقتان» بدل «الحلّان» في معادلة"))

    # 6. Missing discriminating probe on published diagnostic item
    probe = st.get("discriminatingProbe")
    if not isinstance(probe, dict) or not (probe.get("promptAr") or probe.get("questionAr") or "").strip():
        issues.append(("MISSING_DISCRIMINATING_PROBE", "يفتقر إلى مسبار فارق (1 دقيقة)"))

    return issues


def scan_bank(track_filter: str | None = None) -> tuple[int, dict[str, Counter], list[tuple[str, str, str, str]]]:
    data = json.loads(BANK_PATH.read_text(encoding="utf-8"))
    rows = data.get("realExamDiagnosticBank", [])
    by_track: dict[str, Counter] = {}
    findings: list[tuple[str, str, str, str]] = []
    pub_count = 0

    for st in rows:
        tid = st.get("track") or "?"
        if track_filter and tid != track_filter:
            continue
        if st.get("qaGate") in ("published", "approved"):
            pub_count += 1
        errs = audit_step(st)
        for code, msg in errs:
            by_track.setdefault(tid, Counter())[code] += 1
            findings.append((tid, st.get("stepId", "?"), code, msg))

    return pub_count, by_track, findings


def run_hook_mode() -> int:
    """PreToolUse hook: inspect incoming edit/write to diagnostic_runner.json."""
    try:
        payload = json.load(sys.stdin)
    except Exception:
        return 0

    tool_input = payload.get("tool_input") or payload.get("input") or {}
    target_path = str(tool_input.get("Path") or tool_input.get("path") or "").replace("\\", "/")
    if not target_path.endswith("server/data/diagnostic_runner.json"):
        return 0

    # Check newly written snippet for newly introduced vector-without-arrow or multi-part published items
    blobs = []
    for k in ("Replacement", "Content"):
        if isinstance(tool_input.get(k), str):
            blobs.append(tool_input[k])
    for ed in tool_input.get("Edits") or []:
        if isinstance(ed, dict) and isinstance(ed.get("Replacement"), str):
            blobs.append(ed["Replacement"])

    joined = "\n".join(blobs)
    if '"qaGate": "published"' in joined or '"qaGate":"published"' in joined:
        if PARTS_RE.search(joined):
            print(
                json.dumps(
                    {
                        "decision": "block",
                        "reason": "QED Pedagogy Guard: Cannot publish a multi-part exam dump (ج1:/ج2:) as a single diagnostic item. Split into atomic skills or keep qaGate='draft'.",
                    },
                    ensure_ascii=False,
                )
            )
            return 2
        if VECTOR_CONTEXT_RE.search(joined) and (
            BARE_VECTOR_RE.search(joined) or NORM_BARE_VECTOR_RE.search(joined)
        ) and ("\\vec" not in joined and "\\overrightarrow" not in joined and "→" not in joined):
            print(
                json.dumps(
                    {
                        "decision": "block",
                        "reason": "QED Pedagogy Guard: Published vector/barycenter item is missing vector arrows (\\vec{...} or \\overrightarrow{...}).",
                    },
                    ensure_ascii=False,
                )
            )
            return 2
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="QED Diagnostic Pedagogy & Math Guard")
    parser.add_argument("--scan", action="store_true", help="Audit server/data/diagnostic_runner.json")
    parser.add_argument("--track", type=str, default=None, help="Filter by single track (e.g. 2AS-SCI)")
    parser.add_argument("--strict", action="store_true", help="Exit 1 if any blockers found")
    args = parser.parse_args()

    if not args.scan:
        return run_hook_mode()

    pub_count, by_track, findings = scan_bank(args.track)
    scope = args.track or "ALL (1AP–3AS)"
    print(f"QED Diagnostic Pedagogy Guard — {scope}")
    print(f"  Published items scanned: {pub_count}")
    print(f"  Total pedagogy/notation flags: {len(findings)}")
    if by_track:
        code_totals = Counter()
        for tid, cnt in sorted(by_track.items()):
            code_totals.update(cnt)
            summary = ", ".join(f"{k}={v}" for k, v in cnt.most_common())
            print(f"    {tid:8s}: {summary}")
        print("  Overall breakdown:", dict(code_totals.most_common()))
    else:
        print("  PASS: 0 pedagogy/notation blockers.")

    if args.strict and findings:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
