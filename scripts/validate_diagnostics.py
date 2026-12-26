#!/usr/bin/env python3
"""
QED Upstream Diagnostic Validator & Quarantine Gate (1AP–3AS)

Deterministic pre-export gate covering:
  1. Schema, Foreign-Key Provenance & Explicit 6-State qaGate Lifecycle
  2. Exact Symbolic/Rational Math Verification (SymPy + stdlib Fraction/AST engine):
     - PGCD & PPCM identities
     - Pure numeric & fraction equalities
     - Reduced fraction (اختزال) coprimality checks
     - Scientific notation normalization (1 <= |a| < 10) & order-of-magnitude rules
     - Signed product interval bounds (حصر x × y)
  3. Official Algerian Annual Curriculum Pacing Alignment (PACING_MISMATCH)
  4. Delimiter/Formula Truncation, Flattened Math Notation (x2, cm2), Duplicate Clauses,
     Leaked Internal Codes & Missing-Graph Leaks
  5. Canonical SVG XML Balance, viewBox Bounds & Solution-Leak Checks (code + JSON)
  6. Machine-Readable Triage / Quarantine Queue Export (--quarantine-out)

Usage:
  python3 scripts/validate_diagnostics.py
  python3 scripts/validate_diagnostics.py --strict
  python3 scripts/validate_diagnostics.py --track=1AS-ST --strict
  python3 scripts/validate_diagnostics.py --quarantine-out server/exports/triage_queue.json
"""

from __future__ import annotations

import argparse
import ast
import json
import math
import operator
import re
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from fractions import Fraction
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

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
    ROOT / "src" / "lib" / "textbook4amFigures.ts",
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
    "rejected",
    "retired",
}

# Mirrors server/curriculumPacing.ts OFFICIAL_TRACK_TERM_UNITS
OFFICIAL_TRACK_TERM_UNITS: Dict[str, Dict[str, List[int]]] = {
    "1AP": {"T1": [1, 2], "T2": [3, 4], "T3": [4, 5]},
    "2AP": {"T1": [1, 2], "T2": [2, 3], "T3": [3, 4]},
    "3AP": {"T1": [1, 2], "T2": [2, 3], "T3": [3, 4]},
    "4AP": {"T1": [1, 2], "T2": [2, 3], "T3": [3, 4]},
    "5AP": {"T1": [1, 2], "T2": [2, 3], "T3": [3, 4]},
    "1AM": {"T1": [1, 2, 3], "T2": [4, 5, 6], "T3": [6, 7, 8]},
    "2AM": {"T1": [1, 2, 3], "T2": [3, 4, 5], "T3": [5, 6, 7]},
    "3AM": {"T1": [1, 2, 3], "T2": [3, 4, 5], "T3": [5, 6, 7]},
    "4AM": {"T1": [1, 2], "T2": [3, 4, 5], "T3": [5, 6, 7]},
    "1AS-L": {"T1": [1, 2], "T2": [2, 3], "T3": [3, 4]},
    "1AS-ST": {"T1": [1, 2], "T2": [3, 4, 6], "T3": [4, 5, 7]},
    "2AS-GE": {"T1": [1, 2], "T2": [3, 4], "T3": [5, 6]},
    "2AS-LP": {"T1": [1, 2], "T2": [3, 4], "T3": [4, 5]},
    "2AS-MT": {"T1": [1, 2], "T2": [2, 3], "T3": [3, 4]},
    "2AS-SCI": {"T1": [1, 2], "T2": [3, 4, 5], "T3": [5, 6, 7]},
    "3AS-GE": {"T1": [1, 2], "T2": [3, 4], "T3": [5, 6]},
    "3AS-LP": {"T1": [1, 2], "T2": [2, 3], "T3": [3, 4]},
    "3AS-M": {"T1": [1, 2, 3], "T2": [4, 5, 6], "T3": [6, 7, 8]},
    "3AS-SE": {"T1": [1, 2], "T2": [3, 4, 5], "T3": [5, 6, 7]},
    "3AS-TM": {"T1": [1, 2], "T2": [3, 4, 5], "T3": [5, 6, 7]},
}

TOPIC_PACING_RULES: List[Tuple[re.Pattern[str], Set[str], re.Pattern[str], str]] = [
    (
        re.compile(r"^1AS-ST$", re.IGNORECASE),
        {"T1"},
        re.compile(r"(?:الدائرة\s+المثلثية|\bcos\s*\(|\bsin\s*\(|راديان|π\s*/\s*[2346])", re.IGNORECASE),
        "Unit-circle trig (cos/sin) is scheduled from T2 onward in 1AS-ST",
    ),
    (
        re.compile(r"^1AS-ST$", re.IGNORECASE),
        {"T1"},
        re.compile(r"(?:التباين\s*\(?V\)?|الانحراف\s+المعياري|تذبذب\s+العينات)"),
        "Variance/std/sampling statistics belong to T3 in 1AS-ST",
    ),
    (
        re.compile(r"^4AM$", re.IGNORECASE),
        {"T1"},
        re.compile(r"(?:الدالة\s+الخطية|الدالة\s+التآلفية|جملة\s+معادلتين|التكرار\s+المجمع|الانسحاب\s+الذي\s+شعاعه)"),
        "Functions, linear systems, vectors, and statistics belong to T2/T3 in 4AM",
    ),
    (
        re.compile(r"^3AS-(?:SE|M|TM)$", re.IGNORECASE),
        {"T1"},
        re.compile(r"(?:التكامل\s+بالتجزئة|دالة\s+أصلية|الأعداد\s+المركبة|الشكل\s+الأسي|الاحتمالات\s+الشرطية)"),
        "Integrals, complex numbers, and conditional probability belong to T2/T3 in 3AS",
    ),
]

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
NUM_PAT = r"\d{1,3}(?:[ \u00A0]\d{3})*(?:[.,]\d+)?|\d+(?:[.,]\d+)?"
PURE_ARITH_EQ_RE = re.compile(
    r"(?<![A-Za-z0-9_])"
    rf"([\-−+]?\s*(?:\(?\s*(?:{NUM_PAT})\s*\)?(?:\s*[²³])?(?:\s*[\+\-−×\*÷/\^]\s*\(?\s*(?:{NUM_PAT})\s*\)?(?:\s*[²³])?)+))"
    r"\s*=\s*"
    rf"([\-−+]?\s*(?:{NUM_PAT})(?:\s*/\s*(?:{NUM_PAT}))?)"
    r"(?!\s*[\+\-−×\*÷/\^A-Za-z0-9_.,°%])"
)

# Scientific notation claim in answers: e.g. "الكتابة العلمية ... = 6 × 10⁻¹" or "3,5 × 10⁴"
SUPERSCRIPT_MAP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺", "0123456789-+")
SCI_CLAIM_RE = re.compile(
    r"(?:الكتابة\s+العلمية[^=\n]{0,30}[=:]\s*|(?<![\d.,])=\s*)"
    r"([\-−+]?\d+(?:[.,]\d+)?)\s*[×\*]\s*10(?:\^?\s*([\-−+]?\d+)|([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+))"
)

# Signed bounds pair: e.g. "2 ≤ x ≤ 5 و −3 ≤ y ≤ −1"
BOUNDS_PAIR_RE = re.compile(
    r"([\-−+]?\d+(?:[.,]\d+)?)\s*[≤<=]\s*x\s*[≤<=]\s*([\-−+]?\d+(?:[.,]\d+)?)"
    r"\s*(?:و|،|,|;|؛)\s*"
    r"([\-−+]?\d+(?:[.,]\d+)?)\s*[≤<=]\s*y\s*[≤<=]\s*([\-−+]?\d+(?:[.,]\d+)?)"
)
BOUNDS_PROD_ANSWER_RE = re.compile(
    r"([\-−+]?\d+(?:[.,]\d+)?)\s*[≤<=]\s*x\s*[×\*·]?\s*y\s*[≤<=]\s*([\-−+]?\d+(?:[.,]\d+)?)"
)

# Irreducible fraction check: "غير قابل للاختزال ... = a/b"
IRREDUCIBLE_RE = re.compile(
    r"(?:غير\s+قابل\s+للاختزال|مختزل)[^\n]{0,35}?(?:=|:)\s*([\-−+]?\d+)\s*/\s*(\d+)"
)

# Flattened math notation (e.g., "4x2 - 1", "x2 + 2x", "cm2", "10-3")
FLATTENED_NOTATION_RE = re.compile(
    r"(?:\d[xyz][23](?![0-9])|(?<![A-Za-z0-9_])[xyz][23]\s*[+\-−=]|\b(?:cm|mm|dm|km|m)[23]\b(?![A-Za-z0-9_]))"
)

TRAILING_TRUNC_RE = re.compile(r"(?:[+\-−×÷=≤≥<>]\s*$|\(\s*$)")

SVG_LEAK_RE = re.compile(r"(?:الإجابة\s+النموذجية|الحل\s+المقترح|النتيجة\s+النهائية)")

_SAFE_BINOPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
}
_SAFE_UNARY = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}


def normalize_arith_for_eval(expr: str) -> str:
    s = expr.strip()
    s = re.sub(r"(?<=\d)[ \u00A0](?=\d{3}(?!\d))", "", s)
    s = s.replace("−", "-").replace("×", "*").replace("÷", "/").replace("^", "**")
    s = s.replace("²", "**2").replace("³", "**3")
    s = re.sub(r"(\d),(\d)", r"\1.\2", s)
    return s


def _eval_ast_fraction(node: ast.AST) -> Fraction:
    if isinstance(node, ast.Expression):
        return _eval_ast_fraction(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return Fraction(str(node.value))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _SAFE_UNARY:
        return _SAFE_UNARY[type(node.op)](_eval_ast_fraction(node.operand))
    if isinstance(node, ast.BinOp) and type(node.op) in _SAFE_BINOPS:
        left = _eval_ast_fraction(node.left)
        right = _eval_ast_fraction(node.right)
        if isinstance(node.op, ast.Pow):
            if right.denominator != 1 or abs(right.numerator) > 20:
                raise ValueError("Exponent out of exact bounds")
            return left ** int(right.numerator)
        if isinstance(node.op, ast.Div) and right == 0:
            raise ZeroDivisionError()
        return _SAFE_BINOPS[type(node.op)](left, right)
    raise ValueError("Unsupported AST node")


def safe_exact_eval(expr_str: str) -> Optional[float]:
    norm = normalize_arith_for_eval(expr_str)
    if "**" in norm and re.search(r"\*\*\s*\d{3,}", norm):
        return None
    if HAS_SYMPY:
        try:
            val = parse_expr(norm, transformations=SYMPY_TRANSFORMS, evaluate=True)
            return float(sp.N(val))
        except Exception:
            pass
    try:
        tree = ast.parse(norm, mode="eval")
        frac = _eval_ast_fraction(tree)
        return float(frac)
    except Exception:
        return None


def parse_decimal_num(s: str) -> float:
    return float(s.strip().replace("−", "-").replace(",", "."))


LIST_MARKER_RE = re.compile(
    r"(?:(?:^|(?<=[\n.:؛؟]))\s*(?:\d{1,2}|I{1,3}|IV|[أبجدهـ])\)|(?<=،)\s*[أبجدهـ]\))(?=\s)"
)
RAY_NOTATION_RE = re.compile(r"\[[A-Za-z][A-Za-z0-9'′]{1,2}\)")


def check_delimiters(text: str) -> Optional[str]:
    if not text:
        return None
    cleaned = RAY_NOTATION_RE.sub(" RAY ", text)
    cleaned = LIST_MARKER_RE.sub(" ", cleaned)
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

    pipes = cleaned.count("|")
    if pipes % 2 != 0:
        return f"Unbalanced absolute-value pipe '|' (count={pipes})"

    return None


def check_duplicate_clause(text: str) -> Optional[str]:
    cleaned = re.sub(r"\s+", " ", text).strip()
    if len(cleaned) < 40:
        return None
    m = re.search(r"(.{28,}?)\s+\1", cleaned)
    if m:
        return f"Repeated clause inside prompt: '{m.group(1)[:60]}...'"
    return None


def check_pacing_alignment(track: str, unit: Any, term: str, stmt: str) -> Optional[str]:
    t = (term or "").strip().upper()
    if t not in ("T1", "T2", "T3"):
        return None
    try:
        u = int(unit)
    except (TypeError, ValueError):
        return None

    track_map = OFFICIAL_TRACK_TERM_UNITS.get(track)
    if track_map:
        allowed: Set[int] = set(track_map["T1"])
        if t in ("T2", "T3"):
            allowed.update(track_map["T2"])
        if t == "T3":
            allowed.update(track_map["T3"])
        if u > 0 and u not in allowed:
            return f"Unit {u} is not scheduled in {t} for track {track} (allowed up to {t}: {sorted(allowed)})"

    for track_re, forbidden_terms, topic_re, reason in TOPIC_PACING_RULES:
        if track_re.match(track) and t in forbidden_terms:
            m = topic_re.search(stmt)
            if m:
                return f"{reason} (matched '{m.group(0)}')"
    return None


def validate_single_svg(
    raw_svg: str,
    svg_id: str,
    track: str,
    issues: List[Dict[str, Any]],
    check_solution_leak: bool = True,
) -> None:
    try:
        root = ET.fromstring(raw_svg)
    except ET.ParseError as exc:
        issues.append(
            {
                "code": "SVG_INVALID_XML",
                "severity": "blocker",
                "track": track,
                "itemId": svg_id,
                "qaGate": "published",
                "detail": f"Malformed SVG XML: {exc}",
                "snippet": raw_svg[:100].replace("\n", " "),
            }
        )
        return

    vb = root.attrib.get("viewBox") or root.attrib.get("viewbox")
    if not vb:
        issues.append(
            {
                "code": "SVG_MISSING_VIEWBOX",
                "severity": "blocker",
                "track": track,
                "itemId": svg_id,
                "qaGate": "published",
                "detail": "Static canonical SVG is missing a viewBox attribute",
                "snippet": raw_svg[:100].replace("\n", " "),
            }
        )
        return

    vb_parts = [float(p) for p in re.split(r"[\s,]+", vb.strip()) if p]
    if len(vb_parts) != 4 or vb_parts[2] <= 0 or vb_parts[3] <= 0:
        issues.append(
            {
                "code": "SVG_MISSING_VIEWBOX",
                "severity": "blocker",
                "track": track,
                "itemId": svg_id,
                "qaGate": "published",
                "detail": f"Invalid viewBox '{vb}'",
                "snippet": raw_svg[:100].replace("\n", " "),
            }
        )
        return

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
                                "track": track,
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
                                "track": track,
                                "itemId": svg_id,
                                "qaGate": "published",
                                "detail": f"Attribute {attr_y}={val} outside viewBox [{vy}, {vy + vh}]",
                                "snippet": ET.tostring(elem, encoding="unicode")[:100],
                            }
                        )
                        break
                except ValueError:
                    pass

    if check_solution_leak:
        text_content = " ".join(root.itertext())
        if SVG_LEAK_RE.search(text_content):
            issues.append(
                {
                    "code": "SVG_SOLUTION_LEAK",
                    "severity": "blocker",
                    "track": track,
                    "itemId": svg_id,
                    "qaGate": "published",
                    "detail": "Canonical prompt SVG contains solution-leak wording",
                    "snippet": text_content[:100],
                }
            )


def validate_canonical_svgs(
    svg_paths: List[Path],
    dataset_steps: List[Dict[str, Any]],
    issues: List[Dict[str, Any]],
) -> int:
    checked = 0
    for engine_path in svg_paths:
        if not engine_path.exists():
            continue
        src = engine_path.read_text(encoding="utf-8")
        svg_matches = list(re.finditer(r"<svg\b[\s\S]*?</svg>", src))

        for m in svg_matches:
            raw_svg = m.group(0).replace("${FONT}", "STIX Two Text, Georgia, serif")
            if "${" in raw_svg:
                continue
            checked += 1
            line_no = src[: m.start()].count("\n") + 1
            svg_id = f"{engine_path.name}:L{line_no}"
            validate_single_svg(raw_svg, svg_id, "GLOBAL", issues, check_solution_leak=True)

    # Also validate embedded canonicalFigureSvg & solutionFigureSvg inside diagnostic_runner.json
    for st in dataset_steps:
        step_id = st.get("stepId", "UNKNOWN")
        track = st.get("track", "GLOBAL")
        prompt_svg = (st.get("canonicalFigureSvg") or "").strip()
        if prompt_svg.startswith("<svg"):
            checked += 1
            validate_single_svg(prompt_svg, f"{step_id}:canonicalFigureSvg", track, issues, check_solution_leak=True)
        sol_svg = (st.get("solutionFigureSvg") or "").strip()
        if sol_svg.startswith("<svg"):
            checked += 1
            validate_single_svg(sol_svg, f"{step_id}:solutionFigureSvg", track, issues, check_solution_leak=False)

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
    math_checks_run = 0
    pacing_checks_run = 0

    for st in steps:
        track = st.get("track", "")
        if track_filter and track != track_filter:
            continue
        steps_checked += 1
        step_id = st.get("stepId", "UNKNOWN")
        skill_id = st.get("skillId", "")
        gate = st.get("qaGate", "")
        is_pub = gate in ("published", "approved")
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

        # 2b. Official Algerian curriculum pacing alignment (PACING_MISMATCH)
        step_term = st.get("term") or ""
        if step_term:
            pacing_checks_run += 1
            pacing_err = check_pacing_alignment(track, st.get("unit"), step_term, stmt)
            if pacing_err:
                issues.append(
                    {
                        "code": "PACING_MISMATCH",
                        "severity": "blocker" if is_pub else "warning",
                        "track": track,
                        "itemId": step_id,
                        "qaGate": gate,
                        "detail": pacing_err,
                        "snippet": snippet,
                    }
                )

        # 2c. Delimiter / formula truncation & flattened math notation checks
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
        flat_m = FLATTENED_NOTATION_RE.search(stmt)
        if flat_m:
            issues.append(
                {
                    "code": "FLATTENED_MATH_NOTATION",
                    "severity": "warning",
                    "track": track,
                    "itemId": step_id,
                    "qaGate": gate,
                    "detail": f"Flattened power/unit '{flat_m.group(0)}' in student prompt (use superscript or LaTeX)",
                    "snippet": snippet,
                }
            )

        # 2d. Duplicate clause & cross-skill duplicate prompt checks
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

        # 2e. Leaked internal codes in student-facing prompt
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

        # 2f. Missing-graph leak on published steps without figure
        if is_pub and not st.get("hasFigure") and not st.get("canonicalFigureSvg") and MISSING_GRAPH_RE.search(stmt):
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

        # 2g. Exact Symbolic / Rational Math Verification (SymPy + stdlib math/Fraction)
        for field_name, text in (("statementAr", stmt), ("expectedAnswerAr", expected)):
            for m in PGCD_EQ_RE.finditer(text):
                math_checks_run += 1
                a, b, claimed = int(m.group(1)), int(m.group(2)), int(m.group(3))
                actual = math.gcd(a, b)
                if actual != claimed:
                    issues.append(
                        {
                            "code": "SYMPY_MISMATCH",
                            "severity": "blocker" if is_pub else "warning",
                            "track": track,
                            "itemId": step_id,
                            "qaGate": gate,
                            "detail": f"{field_name}: PGCD({a}, {b}) claimed {claimed}, actual={actual}",
                            "snippet": m.group(0),
                        }
                    )
            for m in PPCM_EQ_RE.finditer(text):
                math_checks_run += 1
                a, b, claimed = int(m.group(1)), int(m.group(2)), int(m.group(3))
                actual = math.lcm(a, b)
                if actual != claimed:
                    issues.append(
                        {
                            "code": "SYMPY_MISMATCH",
                            "severity": "blocker" if is_pub else "warning",
                            "track": track,
                            "itemId": step_id,
                            "qaGate": gate,
                            "detail": f"{field_name}: PPCM({a}, {b}) claimed {claimed}, actual={actual}",
                            "snippet": m.group(0),
                        }
                    )

        # Pure numeric & fraction equalities in expectedAnswerAr
        if expected and "≈" not in expected and "بالتقريب" not in expected and "المدور" not in expected:
            for m in PURE_ARITH_EQ_RE.finditer(expected):
                lhs_s, rhs_s = m.group(1), m.group(2)
                if re.search(r"\d+\s*/\s*\d+\s*/\s*\d+", lhs_s):
                    continue
                lhs_v = safe_exact_eval(lhs_s)
                rhs_v = safe_exact_eval(rhs_s)
                if lhs_v is not None and rhs_v is not None:
                    math_checks_run += 1
                    diff = abs(lhs_v - rhs_v)
                    if not math.isfinite(diff) or diff > 1e-4:
                        issues.append(
                            {
                                "code": "SYMPY_MISMATCH",
                                "severity": "warning",
                                "track": track,
                                "itemId": step_id,
                                "qaGate": gate,
                                "detail": f"expectedAnswerAr: '{lhs_s.strip()} = {rhs_s.strip()}' evaluated to {lhs_v:.6g} != {rhs_v:.6g}",
                                "snippet": expected[:100],
                            }
                        )

        # Reduced fraction (اختزال) coprimality verification
        for m in IRREDUCIBLE_RE.finditer(expected):
            num = abs(int(m.group(1).replace("−", "-")))
            den = int(m.group(2))
            if den > 0:
                math_checks_run += 1
                g = math.gcd(num, den)
                if g > 1:
                    issues.append(
                        {
                            "code": "SYMPY_MISMATCH",
                            "severity": "blocker" if is_pub else "warning",
                            "track": track,
                            "itemId": step_id,
                            "qaGate": gate,
                            "detail": f"Claimed irreducible fraction {num}/{den} is still divisible by {g}",
                            "snippet": m.group(0),
                        }
                    )

        # Scientific notation normalization check (1 <= |a| < 10)
        if "الكتابة العلمية" in stmt or "كتابة علمية" in stmt:
            for m in SCI_CLAIM_RE.finditer(expected):
                mantissa = abs(parse_decimal_num(m.group(1)))
                math_checks_run += 1
                if not (1.0 <= mantissa < 10.0):
                    issues.append(
                        {
                            "code": "SYMPY_MISMATCH",
                            "severity": "blocker" if is_pub else "warning",
                            "track": track,
                            "itemId": step_id,
                            "qaGate": gate,
                            "detail": f"Scientific notation mantissa {m.group(1)} violates 1 <= |a| < 10",
                            "snippet": m.group(0),
                        }
                    )

        # Signed interval bounds product verification (a <= x <= b & c <= y <= d => x*y)
        bp = BOUNDS_PAIR_RE.search(stmt)
        if bp and expected:
            ba = BOUNDS_PROD_ANSWER_RE.search(expected)
            if ba:
                math_checks_run += 1
                x1, x2 = parse_decimal_num(bp.group(1)), parse_decimal_num(bp.group(2))
                y1, y2 = parse_decimal_num(bp.group(3)), parse_decimal_num(bp.group(4))
                corners = [x1 * y1, x1 * y2, x2 * y1, x2 * y2]
                lo_exp, hi_exp = min(corners), max(corners)
                lo_got, hi_got = parse_decimal_num(ba.group(1)), parse_decimal_num(ba.group(2))
                if abs(lo_exp - lo_got) > 1e-6 or abs(hi_exp - hi_got) > 1e-6:
                    issues.append(
                        {
                            "code": "SYMPY_MISMATCH",
                            "severity": "blocker" if is_pub else "warning",
                            "track": track,
                            "itemId": step_id,
                            "qaGate": gate,
                            "detail": f"Signed product bounds mismatch: expected [{lo_exp:g} ; {hi_exp:g}], got [{lo_got:g} ; {hi_got:g}]",
                            "snippet": ba.group(0),
                        }
                    )

    # 3. Canonical SVG XML & bounds checks (code sources + JSON dataset)
    svgs_checked = validate_canonical_svgs(svg_paths, steps, issues)

    blockers = [i for i in issues if i["severity"] == "blocker"]
    warnings = [i for i in issues if i["severity"] == "warning"]

    engine_label = f"SymPy {sp.__version__} + exact-rational" if HAS_SYMPY else "exact-rational (Python Fraction/AST)"
    summary = {
        "dataset": str(dataset_path.relative_to(ROOT)),
        "trackFilter": track_filter or "ALL (1AP–3AS)",
        "mathEngine": engine_label,
        "sympyVersion": sp.__version__ if HAS_SYMPY else "stdlib-exact-fallback",
        "stepsChecked": steps_checked,
        "publishedStepsChecked": published_checked,
        "mathChecksRun": math_checks_run,
        "pacingChecksRun": pacing_checks_run,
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
        f"  Math Engine: {summary['mathEngine']} ({summary['mathChecksRun']} exact checks, {summary['pacingChecksRun']} pacing checks)\n"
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
