#!/usr/bin/env python3
"""
QED Exam Generator Engine (v1.0 — QED v2.2 Contract Compliant)
==============================================================
Loads all curated K-12 unit packages (*-unit-*-package.json), the unified
12-year 5-stream prerequisite DAG, and any ingested dzexams draft banks
(qed-ingested-dzexams-draft-bank.json / demo-qed-ingested-draft-bank.json).

Key Guarantees:
1. Strict Publication Gate enforced at query time: `draft`, `rejected`, and
   `retired` items are BLOCKED unless `allow_draft_preview=True` is explicitly
   requested (which attaches a mandatory review watermark).
2. Explicit Mode Separation:
   - `exam-sim`: Official Algerian structure (/10 Primary, /20 Middle & High)
   - `diagnostic`: Atomic probes + distractor-mapped misconception checks
   - `reassessment`: Reads student mastery JSON & prioritizes root/prereq gaps
   - `retention`: Delayed check over mastered skills
3. Multi-Skill Preservation: Never forces multi-skill items into single skills.
4. Programmatic Blueprint & Coverage Audit on every generated exam.
"""
import json
import random
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    from parametric_variants import generate_parametric_pool
except ImportError:
    generate_parametric_pool = None

try:
    from qa_review_engine import apply_qa_overrides, load_4layer_cycle_items
except ImportError:
    apply_qa_overrides = None
    load_4layer_cycle_items = None

GRADE_ORDER = ["1AP", "2AP", "3AP", "4AP", "5AP", "1AM", "2AM", "3AM", "4AM", "1AS", "2AS", "3AS"]

GRADE_LABELS_AR = {
    "1AP": "السنة الأولى ابتدائي",
    "2AP": "السنة الثانية ابتدائي",
    "3AP": "السنة الثالثة ابتدائي",
    "4AP": "السنة الرابعة ابتدائي",
    "5AP": "السنة الخامسة ابتدائي",
    "1AM": "السنة الأولى متوسط",
    "2AM": "السنة الثانية متوسط",
    "3AM": "السنة الثالثة متوسط",
    "4AM": "السنة الرابعة متوسط (BEM)",
    "1AS": "السنة الأولى ثانوي (ج.م.ع.ت)",
    "2AS": "السنة الثانية ثانوي (شعب علمية)",
    "3AS": "السنة الثالثة ثانوي (البكالوريا BAC)",
}

STREAM_META = {
    "ALL": {"ar": "جذع مشترك / عام", "coeff": 2, "duration": 60, "points": 20},
    "TM":  {"ar": "تقني رياضي", "coeff": 6, "duration": 210, "points": 20},
    "GE":  {"ar": "تسيير واقتصاد", "coeff": 5, "duration": 180, "points": 20},
    "SE":  {"ar": "علوم تجريبية", "coeff": 5, "duration": 180, "points": 20},
    "M":   {"ar": "رياضيات", "coeff": 7, "duration": 240, "points": 20},
    "LP":  {"ar": "آداب وفلسفة ولغات أجنبية", "coeff": 2, "duration": 120, "points": 20},
}

DOMAIN_AR = {
    "DOM-NUM": "الأعداد والحساب",
    "DOM-GEO": "الفضاء والهندسة",
    "DOM-MEA": "المقادير والقياس",
    "DOM-DAT": "تنظيم المعطيات والدوال",
}


class PublicationGateBlockedError(RuntimeError):
    """Raised when no published items match and allow_draft_preview is False."""


def _infer_grade_stream(identifier: str) -> tuple[str, str]:
    parts = identifier.split("-")
    grade = parts[1] if len(parts) > 1 else "1AP"
    if grade == "3AS":
        if len(parts) > 2 and parts[2] in ("GE", "SE", "M", "LP", "TM"):
            return grade, parts[2]
        return grade, "TM"
    return grade, "ALL"


class QEDExamEngine:
    def __init__(self, root_dir: Path | str = "."):
        self.root = Path(root_dir)
        self.skills: dict[str, dict] = {}
        self.misconceptions: dict[str, dict] = {}
        self.prereqs: dict[str, set[str]] = defaultdict(set)
        self.items: list[dict] = []
        self.units_meta: dict[tuple[str, str], list[dict]] = defaultdict(list)
        self._load_all()

    def reload(self):
        self.skills.clear()
        self.misconceptions.clear()
        self.prereqs.clear()
        self.items.clear()
        self.units_meta.clear()
        self._load_all()

    def _load_all(self):
        # 1. Load curated unit packages
        unit_files = sorted(self.root.glob("*unit-*-package.json"))
        for uf in unit_files:
            try:
                pkg = json.loads(uf.read_text(encoding="utf-8"))
            except Exception:
                continue
            meta = pkg.get("meta", {})
            unit_code = meta.get("unit_code", uf.stem)
            unit_title = meta.get("unit", uf.stem)

            sample_sid = pkg["skills"][0]["id"] if pkg.get("skills") else "DZ-1AP-SK-001"
            grade, stream = _infer_grade_stream(sample_sid)
            self.units_meta[(grade, stream)].append({"code": unit_code, "title": unit_title})

            for s in pkg.get("skills", []):
                sid = s["id"]
                self.skills[sid] = {
                    "id": sid,
                    "grade": grade,
                    "stream": stream,
                    "unit_code": unit_code,
                    "domain": s.get("domain", "DOM-NUM"),
                    "type": s.get("type", "atomic"),
                    "name": s.get("name", ""),
                    "short": s.get("short", s.get("name", "")),
                    "objs": s.get("objs", []),
                }
                for p in s.get("prereqs", []):
                    self.prereqs[sid].add(p)

            for m in pkg.get("misconceptions", []):
                self.misconceptions[m["id"]] = m

            for it in pkg.get("items", []):
                item_copy = dict(it)
                item_copy.setdefault("grade", grade)
                item_copy.setdefault("stream", stream)
                item_copy.setdefault("unit_code", unit_code)
                item_copy.setdefault("unit_title", unit_title)
                item_copy.setdefault("source_bank", "curated-qed-v2.2")
                item_copy.setdefault("purpose", "diagnostic-and-exam")
                self.items.append(item_copy)

        # 2. Load unified K-12 prerequisite bridge edges
        for edge_file in (
            "_combined_12years_K12_ALL_5_STREAMS_edges.json",
            "_combined_12years_K12_ALL_4_STREAMS_edges.json",
        ):
            ep = self.root / edge_file
            if ep.exists():
                for e in json.loads(ep.read_text(encoding="utf-8")).get("cross_unit_edges", []):
                    self.prereqs[e["to"]].add(e["from"])
                break

        # 3. Load optional ingested dzexams draft banks
        for bank_name in ("qed-ingested-dzexams-draft-bank.json", "demo-qed-ingested-draft-bank.json"):
            bp = self.root / bank_name
            if bp.exists():
                try:
                    data = json.loads(bp.read_text(encoding="utf-8"))
                    for it in data.get("items", []):
                        ic = dict(it)
                        # Normalize BEM stream to ALL for 4AM filtering
                        if ic.get("grade") == "4AM" and ic.get("stream") == "BEM":
                            ic["stream"] = "ALL"
                        ic.setdefault("unit_code", f"{ic.get('grade')}-DZEXAMS")
                        ic.setdefault("unit_title", "أرشيف dzexams المستورد (مسودة)")
                        ic.setdefault("source_bank", bank_name)
                        self.items.append(ic)
                except Exception:
                    pass

        # 4. Load 4-layer cycle bundles (*-4layer-draft.json)
        if load_4layer_cycle_items is not None:
            self.items.extend(load_4layer_cycle_items(self.root))

        if apply_qa_overrides is not None:
            apply_qa_overrides(self.items, self.root)

    def get_ancestors(self, skill_id: str) -> set[str]:
        seen, stack = set(), list(self.prereqs.get(skill_id, ()))
        while stack:
            cur = stack.pop()
            if cur not in seen:
                seen.add(cur)
                stack.extend(self.prereqs.get(cur, ()))
        return seen

    def get_catalog(self) -> dict[str, Any]:
        by_track = defaultdict(lambda: {"total": 0, "published": 0, "draft": 0, "checked": 0, "ingested": 0})
        for it in self.items:
            key = f"{it['grade']}" + (f"-{it['stream']}" if it["grade"] == "3AS" else "")
            st = by_track[key]
            st["total"] += 1
            g = it.get("gate", "draft")
            if g == "published":
                st["published"] += 1
            elif g == "mathematically-checked":
                st["checked"] += 1
            else:
                st["draft"] += 1
            if it.get("source_bank") != "curated-qed-v2.2":
                st["ingested"] += 1

        return {
            "total_skills": len(self.skills),
            "total_items": len(self.items),
            "published_items": sum(1 for i in self.items if i.get("gate") == "published"),
            "grades": [
                {"code": g, "label_ar": GRADE_LABELS_AR[g], "default_points": 10 if g.endswith("AP") else 20}
                for g in GRADE_ORDER
            ],
            "streams_3as": [
                {"code": k, "label_ar": v["ar"], "coeff": v["coeff"], "duration": v["duration"]}
                for k, v in STREAM_META.items()
                if k != "ALL"
            ],
            "tracks": dict(by_track),
            "units": {f"{g}-{s}": u for (g, s), u in self.units_meta.items()},
        }

    def _allocate_points(self, selected: list[dict], total_points: float, mode: str) -> list[float]:
        n = len(selected)
        if n == 0:
            return []
        # Weight by cognitive demand & official dzexams points if present
        weights = []
        for it in selected:
            if it.get("points_official"):
                w = float(it["points_official"])
            else:
                base = {"low": 1.0, "medium": 1.5, "high": 2.2}.get(it.get("diff", "medium"), 1.5)
                if len(it.get("skills", [])) > 1:
                    base += 0.4
                weights.append(base)
                continue
            weights.append(w)

        w_sum = sum(weights) or 1.0
        # Round to nearest 0.5 point and adjust last exercise so sum == total_points exactly
        raw = [max(0.5, round((w / w_sum) * total_points * 2) / 2) for w in weights]
        diff = round((total_points - sum(raw)) * 2) / 2
        raw[-1] = round(max(0.5, raw[-1] + diff) * 2) / 2
        # If still slightly off due to clamping, distribute 0.5 steps
        while round(sum(raw) - total_points, 4) != 0:
            step = 0.5 if sum(raw) < total_points else -0.5
            for idx in range(n - 1, -1, -1):
                if raw[idx] + step >= 0.5:
                    raw[idx] = round(raw[idx] + step, 2)
                    break
        return raw

    def generate_exam(self, blueprint: dict[str, Any]) -> dict[str, Any]:
        grade = str(blueprint.get("grade", "4AM")).upper()
        stream = str(blueprint.get("stream", "SE" if grade == "3AS" else "ALL")).upper()
        if grade != "3AS":
            stream = "ALL"
        mode = blueprint.get("mode", "exam-sim")
        if mode not in ("exam-sim", "diagnostic", "reassessment", "retention"):
            mode = "exam-sim"

        default_pts = 10.0 if grade.endswith("AP") else 20.0
        total_points = float(blueprint.get("total_points") or default_pts)
        num_items = max(2, min(10, int(blueprint.get("num_items") or (4 if not grade.endswith("AP") else 5))))
        duration_min = int(blueprint.get("duration_min") or (60 if grade.endswith("AP") else (120 if grade.endswith("AM") else STREAM_META.get(stream, STREAM_META["ALL"])["duration"])))
        domains_filter = set(blueprint.get("domains") or [])
        units_filter = set(blueprint.get("units") or [])
        include_ingested = bool(blueprint.get("include_ingested", True))
        allow_draft_preview = bool(blueprint.get("allow_draft_preview", False))
        use_parametric = bool(blueprint.get("use_parametric_variants", False))
        variant_label = str(blueprint.get("variant_label", "A")).strip().upper()[:4] or "A"
        student_mastery = blueprint.get("student_mastery") or {}
        seed = blueprint.get("seed")
        rng = random.Random(seed) if seed is not None else random.Random()

        # 0. Optional SymPy-Verified Parametric Pool (for fresh Version A / B / C exams)
        candidate_items = list(self.items)
        if use_parametric and generate_parametric_pool is not None:
            param_pool = generate_parametric_pool(grade, stream, variant_label=variant_label, seed=seed)
            for pit in param_pool:
                pit.setdefault("unit_code", f"{grade}-SYMPY-{variant_label}")
                pit.setdefault("unit_title", f"تمارين بارامترية SymPy — النسخة {variant_label}")
                pit.setdefault("source_bank", "sympy-parametric-v1.1")
            # Prioritize parametric items first so Version A/B/C get fresh verified numbers
            candidate_items = param_pool + candidate_items

        # 1. Filter by grade, stream, domain, unit, source bank
        pool = []
        blocked_count = 0
        for it in candidate_items:
            if it["grade"] != grade or it["stream"] != stream:
                continue
            if domains_filter and it.get("domain") not in domains_filter:
                continue
            if units_filter and it.get("unit_code") not in units_filter:
                continue
            if not include_ingested and it.get("source_bank") != "curated-qed-v2.2":
                continue

            gate = it.get("gate", "draft")
            if gate in ("rejected", "retired"):
                blocked_count += 1
                continue
            if gate != "published" and not allow_draft_preview:
                blocked_count += 1
                continue
            pool.append(it)

        if not pool:
            if blocked_count > 0 and not allow_draft_preview:
                raise PublicationGateBlockedError(
                    f"Publication Gate blocked {blocked_count} non-published items for {grade}/{stream}. "
                    "Enable allow_draft_preview=True for teacher review drafts, or publish items first."
                )
            raise ValueError(f"No items available matching blueprint for {grade}/{stream}.")

        # 2. Mode-Specific Selection Strategy
        def normalize_m(v):
            try:
                f = float(v)
                return f / 100.0 if f > 1.0 else f
            except Exception:
                return 0.5

        mastery_norm = {k: normalize_m(v) for k, v in student_mastery.items()}

        def item_priority(it: dict) -> tuple:
            sks = it.get("skills", [])
            if mode == "reassessment" and mastery_norm:
                # Prioritize weak skills and upstream root prerequisites
                weak_hits = sum(1 for s in sks if mastery_norm.get(s, 0.5) < 0.7)
                anc_weak = sum(1 for s in sks for a in self.get_ancestors(s) if mastery_norm.get(a, 1.0) < 0.4)
                return (-weak_hits, anc_weak, rng.random())
            if mode == "retention" and mastery_norm:
                mast_hits = sum(1 for s in sks if mastery_norm.get(s, 0.0) >= 0.7)
                return (-mast_hits, rng.random())
            if mode == "diagnostic":
                # Prefer items with documented distractor notes & misconception links
                has_dist = 1 if it.get("distractor_note") else 0
                is_atomic = 1 if len(sks) == 1 else 0
                return (-has_dist, -is_atomic, rng.random())
            # exam-sim: prioritize SymPy parametric variants when enabled, then balance difficulty
            sym_prio = 0 if (use_parametric and it.get("sympy_verified")) else 1
            diff_rank = {"low": 0, "medium": 1, "high": 2}.get(it.get("diff", "medium"), 1)
            return (sym_prio, diff_rank, rng.random())

        ranked = sorted(pool, key=item_priority)

        # Diversify across domains & units while avoiding duplicate IDs
        selected, seen_ids = [], set()
        for it in ranked:
            if it["id"] in seen_ids:
                continue
            selected.append(it)
            seen_ids.add(it["id"])
            if len(selected) >= num_items:
                break

        # Order exercises progressively (low -> medium -> high, integrative situation last)
        diff_order = {"low": 0, "medium": 1, "high": 2}
        selected.sort(key=lambda x: (
            1 if ("الوضعية" in x.get("prompt", "") or "المسألة" in x.get("prompt", "")) else 0,
            diff_order.get(x.get("diff", "medium"), 1),
            x["id"],
        ))

        points = self._allocate_points(selected, total_points, mode)
        exercises = []
        covered_skills = set()
        covered_prereqs = set()
        covered_miscs = set()
        has_draft = False

        for idx, (it, pts) in enumerate(zip(selected, points), 1):
            if it.get("gate") != "published":
                has_draft = True
            sks = it.get("skills", [])
            covered_skills.update(sks)
            item_prereqs = sorted({p for s in sks for p in self.prereqs.get(s, set()) if p not in sks})
            covered_prereqs.update(item_prereqs)
            item_miscs = [
                mid for mid, m in self.misconceptions.items()
                if any(s in m.get("skills", []) for s in sks)
            ]
            covered_miscs.update(item_miscs)

            exercises.append({
                "number": idx,
                "label_ar": f"التمرين {idx}" if not ("الوضعية" in it.get("prompt", "") and idx == len(selected)) else "الوضعية الإدماجية",
                "id": it["id"],
                "item_version": it.get("item_version", "1.0.0"),
                "gate": it.get("gate", "draft"),
                "source_bank": it.get("source_bank", "curated-qed-v2.2"),
                "sympy_verified": bool(it.get("sympy_verified", False)),
                "domain": it.get("domain", "DOM-NUM"),
                "domain_ar": DOMAIN_AR.get(it.get("domain", "DOM-NUM"), "الرياضيات"),
                "diff": it.get("diff", "medium"),
                "points": pts,
                "prompt": it.get("prompt", ""),
                "expected": it.get("expected", ""),
                "distractor_note": it.get("distractor_note", ""),
                "rubric": it.get("rubric", {}),
                "skills": [
                    {"id": s, "name": self.skills.get(s, {}).get("name", s)}
                    for s in sks
                ],
                "prereqs": item_prereqs,
                "misconceptions": [
                    {"id": mid, "idea": self.misconceptions[mid].get("idea", "")}
                    for mid in item_miscs if mid in self.misconceptions
                ],
            })

        # 3. Automated Blueprint & Coverage Audit
        point_sum = round(sum(e["points"] for e in exercises), 2)
        audit = {
            "point_sum_valid": abs(point_sum - total_points) < 1e-6,
            "point_sum": point_sum,
            "target_points": total_points,
            "unique_items": len({e["id"] for e in exercises}) == len(exercises),
            "multi_skill_exercises": sum(1 for e in exercises if len(e["skills"]) > 1),
            "skills_covered_count": len(covered_skills),
            "prereqs_linked_count": len(covered_prereqs),
            "misconceptions_probed_count": len(covered_miscs),
            "sympy_verified_count": sum(1 for e in exercises if e.get("sympy_verified")),
            "contains_unreviewed_drafts": has_draft,
            "blocked_by_publication_gate": blocked_count,
            "watermark_ar": "مسودة للمراجعة البيداغوجية — غير منشورة للتلاميذ" if has_draft else None,
        }

        # Blank mastery feedback template to close the loop into QED_Skill_Universe_voice.html
        mastery_template = {
            "student": "اسم التلميذ",
            "exam_ref": f"QED-{grade}-{stream}-{mode.upper()}",
            "mastery": {sid: 0.0 for sid in sorted(covered_skills)},
            "gaps": [],
        }

        s_meta = STREAM_META.get(stream, STREAM_META["ALL"])
        return {
            "exam_id": f"QED-EX-{grade}-{stream}-{variant_label}-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}",
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
            "meta": {
                "grade": grade,
                "grade_ar": GRADE_LABELS_AR.get(grade, grade),
                "stream": stream,
                "stream_ar": s_meta["ar"] if grade == "3AS" else None,
                "coeff": s_meta["coeff"] if grade == "3AS" else None,
                "mode": mode,
                "mode_ar": {
                    "exam-sim": "محاكاة اختبار رسمي",
                    "diagnostic": "تقويم تشخيصي للكشف عن الفجوات",
                    "reassessment": "إعادة تقويم بعد المعالجة",
                    "retention": "فحص الاحتفاظ المؤجّل",
                }[mode],
                "variant_label": variant_label,
                "use_parametric_variants": use_parametric,
                "total_points": total_points,
                "duration_min": duration_min,
            },
            "audit": audit,
            "exercises": exercises,
            "mastery_export_template": mastery_template,
        }
