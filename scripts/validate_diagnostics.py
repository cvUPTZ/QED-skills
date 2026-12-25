#!/usr/bin/env python3
"""
QED Upstream Diagnostic Validator & Quarantine Gate (1AP–3AS)

Deterministic pre-export gate covering:
  1. Schema, Foreign-Key Provenance & Explicit qaGate Lifecycle
  2. SymPy Symbolic Math Consistency (PGCD, PPCM, pure numeric/fraction equalities)
     + Delimiter/Formula Truncation Checks
  3. Duplicate / Concatenated Prompts, Leaked Internal Codes & Missing-Graph Leaks
  4. Canonical SVG XML Balance, viewBox Bounds & Solution-Leak Checks
  5. Machine-Readable Triage / Quarantine Queue Export (--quarantine-out)

Usage:
  python scripts/validate_diagnostics.py
  python scripts/validate_diagnostics.py --strict
  python scripts/validate_diagnostics.py --track=1AS-ST --strict
  python scripts/validate_diagnostics.py --quarantine-out server/exports/triage_queue.json
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    import sympy as sp
    from sympy.parsing.sympy_parser import (
        implicit_multiplication_application,
        parse_expr,
        standard_transformations,
    )

    HAS_SYMPY = True
    SYMPY_TRANSFORMS = standard_transformations + (implicit_multiplication_application,)
except ImportError:
    HAS_SYMPY = False
    SYMPY_TRANSFORMS = ()

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATASET = ROOT / "server" / "data" / "diagnostic_runner.json"
DEFAULT_SVG_SOURCES = [
    ROOT / "server" / "textbook4amService.ts",
    ROOT / "server" / "diagnosticEngine.ts",
]

VALID_GATES = {
    "draft",
    "mathematically-checked",
    "mapping-reviewed",
    "teacher-reviewed",
    "approved",
    "published",
}

INTERNAL_CODE_RE = re.compile(
    r"\b(?:DZ-[1-5]A[PMS][A-Z0-9-]*|[1-5]A[PMS](?:-[A-Z]{1,3})?-\d{3}|MIS-[A-Z0-9-]+|KB-[A-Z0-9-]+)\b"
)

MISSING_GRAPH_RE = re.compile(
    r"بالاعتماد\s+على\s+(?:التمثيل\s+البياني|المنحنى|الشكل\s+المقابل)"
    r"|بقراءة\s+بيانية|المنحنى\s+المقابل|التمثيل\s+البياني\s+المقابل"
    r"|الجدول\s+المقابل|انطلاقاً\s+من\s+(?:التمثيل\s+البياني|المنحنى|الشكل)"
)

PGCD_EQ_RE = re.compile(
    r"\bPGCD\s*\(\s*(\d+)\s*[;؛,]\s*(\d+)\s*\)\s*=\s*(\d+)\b", re.IGNORECASE
)
PPCM_EQ_RE = re.compile(
    r"\bPPCM\s*\(\s*(\d+)\s*[;؛,]\s*(\d+)\s*\)\s*=\s*(\d+)\b", re.IGNORECASE
)

# Pure arithmetic equality (no variables, no units, no ellipses, no chained "+/-" after RHS)
# Supports French thousands spaces (e.g. "16 575")
NUM_PAT = r"\d{1,3}(?:[ \u00A0]\d{3})*(?:[.,]\d+)?|\d+(?:[.,]\d+)?"
PURE_ARITH_EQ_RE = re.compile(
    r"(?<![A-Za-z0-9_])"
    rf"([\-−+]?\s*(?:\(?\s*(?:{NUM_PAT})\s*\)?(?:\s*[²³])?(?:\s*[\+\-−×\*÷/\^]\s*\(?\s*(?:{NUM_PAT})\s*\)?(?:\s*[²³])?)+))"
    r"\s*=\s*"
    rf"([\-−+]?\s*(?:{NUM_PAT})(?:\s*/\s*(?:{NUM_PAT}))?)"
    r"(?!\s*[\+\-−×\*÷/\^A-Za-z0-9_.,°%])"
)

TRAILING_TRUNC_RE = re.compile(r"(?:[+\-−×÷=≤≥<>]\s*$|\(\s*$)")

SVG_LEAK_RE = re.compile(r"(?:الإجابة\s+النموذجية|الحل\s+المقترح|النتيجة\s+النهائية)")


def normalize_arith_for_sympy(expr: str) -> str:
    s = expr.strip()
    # Collapse French thousands spaces: "16 575" -> "16575"
    s = re.sub(r"(?<=\d)[ \u00A0](?=\d{3}(?!\d))", "", s)
    s = s.replace("−", "-").replace("×", "*").replace("÷", "/").replace("^", "**")
    s = s.replace("²", "**2").replace("³", "**3")
    # Convert French decimal comma (3,5 -> 3.5)
    s = re.sub(r"(\d),(\d)", r"\1.\2", s)
    return s


def safe_sympy_eval(expr_str: str) -> Optional[Any]:
    if not HAS_SYMPY:
        return None
    norm = normalize_arith_for_sympy(expr_str)
    # Guard against huge exponents or weird tokens
    if "**" in norm and re.search(r"\*\*\s*\d{3,}", norm):
        return None
    try:
        # Use Rational for exact decimal/fraction arithmetic where possible
        val = parse_expr(norm, transformations=SYMPY_TRANSFORMS, evaluate=True)
        return val
    except Exception:
        return None


# Algerian exam list markers ONLY at line/sentence boundaries (digits never after '،', Arabic sub-letters may follow '،')
LIST_MARKER_RE = re.compile(
    r"(?:(?:^|(?<=[\n.:؛؟]))\s*(?:\d{1,2}|I{1,3}|IV|[أبجدهـ])\)|(?<=،)\s*[أبجدهـ]\))(?=\s)"
)
# French/Algerian geometric half-line (ray) notation like [AB), [Ox), [CA)
RAY_NOTATION_RE = re.compile(r"\[[A-Za-z][A-Za-z0-9'′]{1,2}\)")


def check_delimiters(text: str) -> Optional[str]:
    if not text:
        return None
    # Ignore Algerian exam list markers ("1) ", "أ) ") and ray notations ("[AB)", "[Ox)")
    cleaned = RAY_NOTATION_RE.sub(" RAY ", text)
    cleaned = LIST_MARKER_RE.sub(" ", cleaned)
    # Parentheses balance
    depth = 0
    for ch in cleaned:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth < 0:
                return "Unmatched closing parenthesis ')'"
    if depth != 0:
        return f"Unclosed parenthesis '(' (depth={depth})"

    # Curly braces balance
    cdepth = 0
    for ch in cleaned:
        if ch == "{":
            cdepth += 1
        elif ch == "}":
            cdepth -= 1
            if cdepth < 0:
                return "Unmatched closing brace '}'"
    if cdepth != 0:
        return f"Unclosed brace '{{' (depth={cdepth})"

    # Pipe |...| count (must be even when used for absolute values)
    pipes = cleaned.count("|")
    if pipes % 2 != 0:
        return f"Unbalanced absolute-value pipe '|' (count={pipes})"

    return None


def check_duplicate_clause(text: str) -> Optional[str]:
    cleaned = re.sub(r"\s+", " ", text).strip()
    if len(cleaned) < 40:
        return None
    # Detect exact repeated sentence/clause of >= 28 chars inside the same prompt
    m = re.search(r"(.{28,}?)\s+\1", cleaned)
    if m:
        return f"Repeated clause inside prompt: '{m.group(1)[:60]}...'"
    return None


def validate_canonical_svgs(svg_paths: List[Path], issues: List[Dict[str, Any]]) -> int:
    checked = 0
    for engine_path in svg_paths:
        if not engine_path.exists():
            continue
        src = engine_path.read_text(encoding="utf-8")
        svg_matches = list(re.finditer(r"<svg\b[\s\S]*?</svg>", src))

        for m in svg_matches:
            raw_svg = m.group(0)
            if "${" in raw_svg:
                continue
            checked += 1
            line_no = src[: m.start()].count("\n") + 1
            svg_id = f"{engine_path.name}:L{line_no}"

            try:
                root = ET.fromstring(raw_svg)
            except ET.ParseError as exc:
                issues.append(
                    {
                        "code": "SVG_INVALID_XML",
                        "severity": "blocker",
                        "track": "GLOBAL",
                        "itemId": svg_id,
                        "qaGate": "published",
                        "detail": f"Malformed SVG XML: {exc}",
                        "snippet": raw_svg[:100].replace("\n", " "),
                    }
                )
                continue

            vb = root.attrib.get("viewBox") or root.attrib.get("viewbox")
            if not vb:
                issues.append(
                    {
                        "code": "SVG_MISSING_VIEWBOX",
                        "severity": "blocker",
                        "track": "GLOBAL",
                        "itemId": svg_id,
                        "qaGate": "published",
                        "detail": "Static canonical SVG is missing a viewBox attribute",
                        "snippet": raw_svg[:100].replace("\n", " "),
                    }
                )
                continue

            vb_parts = [float(p) for p in re.split(r"[\s,]+", vb.strip()) if p]
            if len(vb_parts) != 4 or vb_parts[2] <= 0 or vb_parts[3] <= 0:
                issues.append(
                    {
                        "code": "SVG_MISSING_VIEWBOX",
                        "severity": "blocker",
                        "track": "GLOBAL",
                        "itemId": svg_id,
                        "qaGate": "published",
                        "detail": f"Invalid viewBox '{vb}'",
                        "snippet": raw_svg[:100].replace("\n", " "),
                    }
                )
                continue

            vx, vy, vw, vh = vb_parts
            margin = max(vw, vh) * 0.25
            for elem in root.iter():
                for attr_x in ("x", "cx", "x1", "x2"):
                    if attr_x in elem.attrib:
                        try:
                            val = float(elem.attrib[attr_x])
                            if val < vx - margin or val > vx + vw + margin:
                                issues.append(
                                    {
                                        "code": "SVG_OUT_OF_BOUNDS",
                                        "severity": "warning",
                                        "track": "GLOBAL",
                                        "itemId": svg_id,
                                        "qaGate": "published",
                                        "detail": f"Attribute {attr_x}={val} outside viewBox [{vx}, {vx + vw}]",
                                        "snippet": ET.tostring(elem, encoding="unicode")[:100],
                                    }
                                )
                                break
                        except ValueError:
                            pass
                for attr_y in ("y", "cy", "y1", "y2"):
                    if attr_y in elem.attrib:
                        try:
                            val = float(elem.attrib[attr_y])
                            if val < vy - margin or val > vy + vh + margin:
                                issues.append(
                                    {
                                        "code": "SVG_OUT_OF_BOUNDS",
                                        "severity": "warning",
                                        "track": "GLOBAL",
                                        "itemId": svg_id,
                                        "qaGate": "published",
                                        "detail": f"Attribute {attr_y}={val} outside viewBox [{vy}, {vy + vh}]",
                                        "snippet": ET.tostring(elem, encoding="unicode")[:100],
                                    }
                                )
                                break
                        except ValueError:
                            pass

            text_content = " ".join(root.itertext())
            if SVG_LEAK_RE.search(text_content):
                issues.append(
                    {
                        "code": "SVG_SOLUTION_LEAK",
                        "severity": "blocker",
                        "track": "GLOBAL",
                        "itemId": svg_id,
                        "qaGate": "published",
                        "detail": "Canonical prompt SVG contains solution-leak wording",
                        "snippet": text_content[:100],
                    }
                )

    return checked


def validate_dataset(
    dataset_path: Path,
    svg_paths: List[Path],
    track_filter: Optional[str] = None,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    data = json.loads(dataset_path.read_text(encoding="utf-8"))
    issues: List[Dict[str, Any]] = []

    skills = data.get("diagnosticMaster", [])
    steps = data.get("realExamDiagnosticBank", [])
    routes = data.get("dagBacktrackRoutes", [])
    misconceptions = data.get("misconceptionsBank", [])

    skill_ids = {s["skillId"] for s in skills}
    misconception_ids = {m["misconceptionId"] for m in misconceptions}

    # 1. Foreign-key provenance checks on DAG routes & master skills
    for r in routes:
        src_id = r.get("sourcePrereqSkillId")
        tgt_id = r.get("targetSkillId")
        if src_id and src_id not in skill_ids:
            issues.append(
                {
                    "code": "SCHEMA_ORPHAN",
                    "severity": "blocker",
                    "track": r.get("targetTrack", "GLOBAL"),
                    "itemId": f"{src_id}->{tgt_id}",
                    "qaGate": "published",
                    "detail": f"Backtrack sourcePrereqSkillId '{src_id}' not found in diagnosticMaster",
                    "snippet": "",
                }
            )
        if tgt_id and tgt_id not in skill_ids:
            issues.append(
                {
                    "code": "SCHEMA_ORPHAN",
                    "severity": "blocker",
                    "track": r.get("targetTrack", "GLOBAL"),
                    "itemId": f"{src_id}->{tgt_id}",
                    "qaGate": "published",
                    "detail": f"Backtrack targetSkillId '{tgt_id}' not found in diagnosticMaster",
                    "snippet": "",
                }
            )

    for sk in skills:
        if track_filter and sk.get("track") != track_filter:
            continue
        p2 = sk.get("phase2DiscriminatingProbe") or {}
        mid = p2.get("misconceptionId")
        if mid and mid not in misconception_ids:
            issues.append(
                {
                    "code": "SCHEMA_ORPHAN",
                    "severity": "blocker",
                    "track": sk.get("track", ""),
                    "itemId": sk.get("skillId", ""),
                    "qaGate": sk.get("qaGate", "draft"),
                    "detail": f"misconceptionId '{mid}' not found in misconceptionsBank",
                    "snippet": "",
                }
            )

    # 2. Step-level checks (all 1AP–3AS banks)
    seen_statements: Dict[str, Tuple[str, str]] = {}
    steps_checked = 0
    published_checked = 0
    sympy_checks_run = 0

    for st in steps:
        track = st.get("track", "")
        if track_filter and track != track_filter:
            continue
        steps_checked += 1
        step_id = st.get("stepId", "UNKNOWN")
        skill_id = st.get("skillId", "")
        gate = st.get("qaGate", "")
        is_pub = gate == "published"
        if is_pub:
            published_checked += 1

        stmt = (st.get("statementAr") or "").strip()
        expected = (st.get("expectedAnswerAr") or "").strip()
        snippet = re.sub(r"\s+", " ", stmt)[:100]

        # 2a. Gate enum & schema checks
        if gate not in VALID_GATES:
            issues.append(
                {
                    "code": "INVALID_GATE_STATE",
                    "severity": "blocker",
                    "track": track,
                    "itemId": step_id,
                    "qaGate": gate,
                    "detail": f"Unknown qaGate '{gate}' (expected one of {sorted(VALID_GATES)})",
                    "snippet": snippet,
                }
            )

        if skill_id not in skill_ids:
            issues.append(
                {
                    "code": "SCHEMA_ORPHAN",
                    "severity": "blocker",
                    "track": track,
                    "itemId": step_id,
                    "qaGate": gate,
                    "detail": f"step.skillId '{skill_id}' not found in diagnosticMaster",
                    "snippet": snippet,
                }
            )

        if is_pub and (not stmt or not expected):
            issues.append(
                {
                    "code": "UNVERIFIED_PUBLISHED",
                    "severity": "blocker",
                    "track": track,
                    "itemId": step_id,
                    "qaGate": gate,
                    "detail": "Published step is missing statementAr or expectedAnswerAr",
                    "snippet": snippet,
                }
            )

        # 2b. Delimiter / formula truncation checks
        delim_err = check_delimiters(stmt)
        if delim_err:
            issues.append(
                {
                    "code": "FORMULA_TRUNCATED",
                    "severity": "blocker" if is_pub else "warning",
                    "track": track,
                    "itemId": step_id,
                    "qaGate": gate,
                    "detail": f"statementAr: {delim_err}",
                    "snippet": snippet,
                }
            )
        if stmt and TRAILING_TRUNC_RE.search(stmt):
            issues.append(
                {
                    "code": "FORMULA_TRUNCATED",
                    "severity": "blocker" if is_pub else "warning",
                    "track": track,
                    "itemId": step_id,
                    "qaGate": gate,
                    "detail": "statementAr ends with a dangling math operator or open parenthesis",
                    "snippet": snippet,
                }
            )

        # 2c. Duplicate clause & cross-skill duplicate prompt checks
        dup_clause = check_duplicate_clause(stmt)
        if dup_clause:
            issues.append(
                {
                    "code": "DUPLICATE_TEXT",
                    "severity": "blocker" if is_pub else "warning",
                    "track": track,
                    "itemId": step_id,
                    "qaGate": gate,
                    "detail": dup_clause,
                    "snippet": snippet,
                }
            )

        norm_stmt = re.sub(r"\s+", " ", stmt)
        if is_pub and len(norm_stmt) >= 35:
            prev = seen_statements.get(norm_stmt)
            if prev and prev[1] != skill_id:
                issues.append(
                    {
                        "code": "DUPLICATE_TEXT",
                        "severity": "warning",
                        "track": track,
                        "itemId": step_id,
                        "qaGate": gate,
                        "detail": f"Exact statement duplicated across different skills ({prev[0]}/{prev[1]} vs {step_id}/{skill_id})",
                        "snippet": snippet,
                    }
                )
            else:
                seen_statements[norm_stmt] = (step_id, skill_id)

        # 2d. Leaked internal codes in student-facing prompt
        code_m = INTERNAL_CODE_RE.search(stmt)
        if code_m:
            issues.append(
                {
                    "code": "LEAKED_INTERNAL_CODE",
                    "severity": "blocker" if is_pub else "warning",
                    "track": track,
                    "itemId": step_id,
                    "qaGate": gate,
                    "detail": f"Internal identifier '{code_m.group(0)}' leaked into student statementAr",
                    "snippet": snippet,
                }
            )

        # 2e. Missing-graph leak on published steps without figure
        if is_pub and not st.get("hasFigure") and MISSING_GRAPH_RE.search(stmt):
            issues.append(
                {
                    "code": "MISSING_GRAPH_LEAK",
                    "severity": "warning",
                    "track": track,
                    "itemId": step_id,
                    "qaGate": gate,
                    "detail": "Published step references external graph/figure with hasFigure=false",
                    "snippet": snippet,
                }
            )

        # 2f. SymPy consistency checks on expectedAnswerAr & statementAr
        if HAS_SYMPY:
            for field_name, text in (("statementAr", stmt), ("expectedAnswerAr", expected)):
                for m in PGCD_EQ_RE.finditer(text):
                    sympy_checks_run += 1
                    a, b, claimed = int(m.group(1)), int(m.group(2)), int(m.group(3))
                    actual = int(sp.gcd(a, b))
                    if actual != claimed:
                        issues.append(
                            {
                                "code": "SYMPY_MISMATCH",
                                "severity": "blocker" if is_pub else "warning",
                                "track": track,
                                "itemId": step_id,
                                "qaGate": gate,
                                "detail": f"{field_name}: PGCD({a}, {b}) claimed {claimed}, SymPy={actual}",
                                "snippet": m.group(0),
                            }
                        )
                for m in PPCM_EQ_RE.finditer(text):
                    sympy_checks_run += 1
                    a, b, claimed = int(m.group(1)), int(m.group(2)), int(m.group(3))
                    actual = int(sp.lcm(a, b))
                    if actual != claimed:
                        issues.append(
                            {
                                "code": "SYMPY_MISMATCH",
                                "severity": "blocker" if is_pub else "warning",
                                "track": track,
                                "itemId": step_id,
                                "qaGate": gate,
                                "detail": f"{field_name}: PPCM({a}, {b}) claimed {claimed}, SymPy={actual}",
                                "snippet": m.group(0),
                            }
                        )

            # Check pure numeric equalities in expectedAnswerAr (skip rounded/approx answers with ≈)
            if expected and "≈" not in expected and "بالتقريب" not in expected and "المدور" not in expected:
                for m in PURE_ARITH_EQ_RE.finditer(expected):
                    lhs_s, rhs_s = m.group(1), m.group(2)
                    # Skip date/ratio/time-like patterns
                    if re.search(r"\d+\s*/\s*\d+\s*/\s*\d+", lhs_s):
                        continue
                    lhs_v = safe_sympy_eval(lhs_s)
                    rhs_v = safe_sympy_eval(rhs_s)
                    if lhs_v is not None and rhs_v is not None:
                        sympy_checks_run += 1
                        try:
                            diff = abs(float(sp.N(lhs_v - rhs_v)))
                            if not math.isfinite(diff) or diff > 1e-4:
                                issues.append(
                                    {
                                        "code": "SYMPY_MISMATCH",
                                        "severity": "warning",
                                        "track": track,
                                        "itemId": step_id,
                                        "qaGate": gate,
                                        "detail": f"expectedAnswerAr: '{lhs_s.strip()} = {rhs_s.strip()}' evaluated to {sp.N(lhs_v, 6)} != {sp.N(rhs_v, 6)}",
                                        "snippet": expected[:100],
                                    }
                                )
                        except Exception:
                            pass

    # 3. Canonical SVG XML & bounds checks
    svgs_checked = validate_canonical_svgs(svg_paths, issues)

    blockers = [i for i in issues if i["severity"] == "blocker"]
    warnings = [i for i in issues if i["severity"] == "warning"]

    summary = {
        "dataset": str(dataset_path.relative_to(ROOT)),
        "trackFilter": track_filter or "ALL (1AP–3AS)",
        "sympyVersion": sp.__version__ if HAS_SYMPY else "unavailable",
        "stepsChecked": steps_checked,
        "publishedStepsChecked": published_checked,
        "sympyChecksRun": sympy_checks_run,
        "canonicalSvgsChecked": svgs_checked,
        "blockerCount": len(blockers),
        "warningCount": len(warnings),
        "byCode": dict(Counter(i["code"] for i in issues)),
    }
    return summary, issues


def main() -> int:
    parser = argparse.ArgumentParser(description="QED Upstream Diagnostic Validator (1AP–3AS)")
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--track", type=str, default=None, help="Filter to a single track (e.g. 1AS-ST, 4AM)")
    parser.add_argument("--strict", action="store_true", help="Exit 1 if any blocker is found")
    parser.add_argument("--quarantine-out", type=Path, default=None, help="Write JSON triage queue to path")
    parser.add_argument("--limit", type=int, default=20, help="Max issues to print to stdout")
    args = parser.parse_args()

    summary, issues = validate_dataset(args.dataset, DEFAULT_SVG_SOURCES, args.track)

    if args.quarantine_out:
        args.quarantine_out.parent.mkdir(parents=True, exist_ok=True)
        payload = {"summary": summary, "triageQueue": issues}
        args.quarantine_out.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
        )

    print(
        f"\nQED Upstream Diagnostic Validator — {summary['trackFilter']}\n"
        f"  SymPy: {summary['sympyVersion']} ({summary['sympyChecksRun']} symbolic checks)\n"
        f"  Steps: {summary['stepsChecked']} total ({summary['publishedStepsChecked']} published) | "
        f"Canonical SVGs: {summary['canonicalSvgsChecked']}\n"
        f"  Result: {summary['blockerCount']} blocker(s), {summary['warningCount']} warning(s)"
    )
    if summary["byCode"]:
        print("  Breakdown:", ", ".join(f"{k}={v}" for k, v in sorted(summary["byCode"].items())))

    blockers = [i for i in issues if i["severity"] == "blocker"]
    if blockers:
        print(f"\nTop {min(len(blockers), args.limit)} blocker(s):")
        for b in blockers[: args.limit]:
            print(f"  [{b['code']}] {b['track']} / {b['itemId']} ({b['qaGate']}): {b['detail']}")
            if b["snippet"]:
                print(f"    Snippet: {b['snippet']}")

    if args.strict and blockers:
        print("\nGATE FAILED: PDF export / release blocked due to upstream blockers.")
        return 1

    print("\nGATE PASSED." if not blockers else "\nReport complete (run with --strict to enforce blocking).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
