---
name: qed-diagnostic-auditor
description: Audits and rebuilds QED diagnostic items (1AP-3AS) one track at a time so every published item is a true atomic diagnostic question (not a compound exam dump), independently math-verified via SymPy/coordinates, with proper vector/LaTeX notation and a 1-minute discriminating probe.
---

# QED Diagnostic Pedagogy & Math Auditor

Use this skill whenever auditing, fixing, or authoring diagnostic items in `server/data/diagnostic_runner.json`.

## Non-Negotiable Rules
1. **Atomic Diagnostic ≠ Exam Dump**:
   - A published diagnostic item MUST test **one atomic skill** (at most 1–2 closely coupled micro-prompts on the same skill).
   - NEVER publish a multi-part exam exercise (`ج1:` + `ج2:`, or 3–4 chained questions where Q2 depends on Q1) as a single diagnostic item.
2. **Independent Mathematical Proof (Never Trust Legacy Answers)**:
   - Recompute EVERY equation, barycenter/vector identity (using explicit coordinates in SymPy!), derivative, limit, sign table, and geometry measurement from scratch.
   - If a legacy item is mathematically impossible or contradictory (e.g., non-collinear barycenter points), **demote to `draft` or replace with a verified atomic item** immediately.
3. **Strict Mathematical Notation**:
   - Vector & barycenter items MUST use explicit vector arrows (`\vec{AI}`, `\overrightarrow{MA}`), never bare `3AI + 2IC = 0`.
   - Separate givens (`المعطيات`) and request (`المطلوب`) onto distinct lines.
   - Use Arabic decimal commas where appropriate and avoid raw `|` separators that corrupt RTL/LTR BiDi.
4. **Error-Revealing Design**:
   - Choose numbers/domains that expose misconceptions rather than hiding them by coincidence (e.g. non-symmetric domain for parity probe, unequal decimal lengths for decimal comparison).
   - Every published item MUST have: model answer + accepted alternatives, 4 progressive non-leaking hints, a 1-minute discriminating probe, and a 0-hint transfer variant.

## Standard Track-by-Track Audit Procedure
1. Run `python scripts/diagnostic_pedagogy_guard.py --scan --track <TRACK>` to list every compound exam dump, missing vector arrow, missing figure, or missing probe.
2. Inspect every flagged item in `server/data/diagnostic_runner.json` and independently verify its math with Python/SymPy.
3. Either:
   - **Demote** broken/compound legacy items to `"qaGate": "draft"` so students never see them, OR
   - **Rebuild** them into clean atomic diagnostic items for that track.
4. Re-run:
   - `python scripts/diagnostic_pedagogy_guard.py --scan --track <TRACK> --strict`
   - `npm run verify:all` (`validate_diagnostics.py --strict`, `verify:paper`, `tsc --noEmit`)
5. Report exact before/after counts per track — never claim a track is clean if any item was skipped.
