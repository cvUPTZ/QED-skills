#!/usr/bin/env python3
"""
QED Teacher QA Review Queue & Publication Gate Engine (v1.0)
============================================================
Implements the official 8-state QED Assessment Publication Lifecycle:
    draft -> mathematically-checked -> mapping-reviewed -> teacher-reviewed
          -> approved -> published | rejected | retired

Design Guarantees:
1. Non-destructive persistence: stores teacher reviews and state transitions in
   `qed_qa_overrides.json` + append-only `qed_qa_audit_log.jsonl`, keeping
   original curated `*-unit-*-package.json` and ingested banks intact.
2. Strict Publish Guardrail: promoting an item to `published` REQUIRES:
   - non-empty `reviewer_name`
   - all 4 QA checklist confirmations (`math_ok`, `mapping_ok`, `rubric_ok`, `language_ok`)
   - a verified `expected` solution (blocks `PENDING_TEACHER_SOLUTION_VERIFICATION`).
3. Runtime Integration: `apply_qa_overrides()` is consumed by `exam_engine.py`
   and `learning_path_planner.py` so runtime publication gates enforce teacher
   approvals and rejections immediately.
"""
import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

VALID_STATES = [
    "draft",
    "mathematically-checked",
    "mapping-reviewed",
    "teacher-reviewed",
    "approved",
    "published",
    "rejected",
    "retired",
]

STATE_LABELS_AR = {
    "draft": "مسودة (Draft)",
    "mathematically-checked": "مدقّق رياضياً",
    "mapping-reviewed": "مدقّق الربط بالمهارات",
    "teacher-reviewed": "مُراجَع من الأستاذ",
    "approved": "مُعتمَد للنشر",
    "published": "منشور للتلاميذ ✓",
    "rejected": "مرفوض ✕",
    "retired": "مُؤرشَف (Retired)",
}



def load_4layer_cycle_items(root_dir: Path | str = ".") -> list[dict]:
    """Load items from any *-4layer-draft.json cycle bundles in root_dir or immediate subfolders."""
    root = Path(root_dir)
    found = sorted(set(list(root.glob("*-4layer-draft.json")) + list(root.glob("*/*-4layer-draft.json"))))
    items: list[dict] = []
    for fp in found:
        try:
            data = json.loads(fp.read_text(encoding="utf-8"))
        except Exception:
            continue
        for doc in data.get("documents", []):
            grade = str(doc.get("grade", "1AP")).upper()
            stream = str(doc.get("stream", "ALL")).upper()
            if grade != "3AS":
                stream = "ALL"
            doc_id = doc.get("doc_id", fp.stem)
            kind = doc.get("kind", "devoir")
            for it in doc.get("items", []):
                ic = dict(it)
                ic.setdefault("grade", grade)
                ic.setdefault("stream", stream)
                ic.setdefault("unit_code", doc_id)
                ic.setdefault("unit_title", f"{doc_id} ({kind})")
                ic.setdefault("source_bank", fp.name)
                ic.setdefault("domain", "DOM-NUM")
                ic.setdefault("diff", "medium")
                ic.setdefault("gate", "draft")
                if not ic.get("prompt"):
                    sk_str = ", ".join(ic.get("skills", []))
                    ic["prompt"] = f"[{doc_id} · {ic.get('id', '')}] بند مهيكل للمهارات: {sk_str}"
                items.append(ic)
    return items


def load_qa_overrides(root_dir: Path | str = ".") -> dict[str, dict]:
    p = Path(root_dir) / "qed_qa_overrides.json"
    if not p.exists():
        return {}
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return {}


def apply_qa_overrides(items: list[dict], root_dir: Path | str = ".") -> list[dict]:
    """Overlay persisted QA state, verified solution, and review metadata onto items & steps."""
    overrides = load_qa_overrides(root_dir)
    if not overrides:
        return items
    for it in items:
        ov = overrides.get(it.get("id"))
        if not ov:
            continue
        it["gate"] = ov["gate"]
        if ov.get("verified_expected"):
            it["expected"] = ov["verified_expected"]
        it["qa_review"] = {
            "reviewer": ov.get("reviewer"),
            "reviewed_at": ov.get("reviewed_at"),
            "notes": ov.get("notes", ""),
            "checklist": ov.get("checklist", {}),
        }
        # Propagate gate to decomposed ExerciseSteps as well
        for st in it.get("steps", []):
            st["gate"] = ov["gate"]
    return items


class QEDQAReviewEngine:
    def __init__(self, root_dir: Path | str = "."):
        self.root = Path(root_dir)
        self.overrides_path = self.root / "qed_qa_overrides.json"
        self.audit_log_path = self.root / "qed_qa_audit_log.jsonl"

    def _load_all_items(self) -> list[dict]:
        from exam_engine import _infer_grade_stream
        items = []

        # 1. Curated unit packages
        for uf in sorted(self.root.glob("*unit-*-package.json")):
            try:
                pkg = json.loads(uf.read_text(encoding="utf-8"))
            except Exception:
                continue
            sample_sid = pkg["skills"][0]["id"] if pkg.get("skills") else "DZ-1AP-SK-001"
            grade, stream = _infer_grade_stream(sample_sid)
            unit_code = pkg.get("meta", {}).get("unit_code", uf.stem)
            for it in pkg.get("items", []):
                ic = dict(it)
                ic.setdefault("grade", grade)
                ic.setdefault("stream", stream)
                ic.setdefault("unit_code", unit_code)
                ic.setdefault("source_bank", "curated-qed-v2.2")
                items.append(ic)

        # 2. Ingested dzexams banks
        for bank_name in ("qed-ingested-dzexams-draft-bank.json", "demo-qed-ingested-draft-bank.json"):
            bp = self.root / bank_name
            if not bp.exists():
                continue
            try:
                data = json.loads(bp.read_text(encoding="utf-8"))
                for it in data.get("items", []):
                    ic = dict(it)
                    if ic.get("grade") == "4AM" and ic.get("stream") == "BEM":
                        ic["stream"] = "ALL"
                    ic.setdefault("unit_code", f"{ic.get('grade')}-DZEXAMS")
                    ic.setdefault("source_bank", bank_name)
                    items.append(ic)
            except Exception:
                pass

        # 3. Load 4-layer cycle bundles (*-4layer-draft.json)
        items.extend(load_4layer_cycle_items(self.root))

        return apply_qa_overrides(items, self.root)

    def get_queue(self, grade: str = "ALL", state: str = "ALL", source: str = "ALL") -> dict[str, Any]:
        all_items = self._load_all_items()
        state_counts = Counter(it.get("gate", "draft") for it in all_items)
        grades_present = sorted({it["grade"] for it in all_items})

        filtered = []
        for it in all_items:
            if grade != "ALL" and it.get("grade") != grade:
                continue
            if state != "ALL" and it.get("gate", "draft") != state:
                continue
            if source == "curated" and it.get("source_bank") != "curated-qed-v2.2":
                continue
            if source == "ingested" and it.get("source_bank") == "curated-qed-v2.2":
                continue
            filtered.append({
                "id": it["id"],
                "grade": it.get("grade"),
                "stream": it.get("stream", "ALL"),
                "unit_code": it.get("unit_code", ""),
                "domain": it.get("domain", "DOM-NUM"),
                "diff": it.get("diff", "medium"),
                "gate": it.get("gate", "draft"),
                "gate_ar": STATE_LABELS_AR.get(it.get("gate", "draft"), it.get("gate", "draft")),
                "source_bank": it.get("source_bank", "curated-qed-v2.2"),
                "prompt": it.get("prompt", ""),
                "expected": it.get("expected", ""),
                "skills": it.get("skills", []),
                "steps_count": len(it.get("steps", [])),
                "steps": it.get("steps", []),
                "rubric": it.get("rubric", {}),
                "distractor_note": it.get("distractor_note", ""),
                "qa_review": it.get("qa_review"),
            })

        return {
            "total_all": len(all_items),
            "filtered_count": len(filtered),
            "state_counts": {st: state_counts.get(st, 0) for st in VALID_STATES},
            "valid_states": [{"code": st, "label_ar": STATE_LABELS_AR[st]} for st in VALID_STATES],
            "grades": grades_present,
            "items": filtered,
        }

    def get_audit_log(self, limit: int = 50) -> dict[str, Any]:
        if not self.audit_log_path.exists():
            return {"entries": [], "count": 0}
        lines = [ln for ln in self.audit_log_path.read_text(encoding="utf-8").splitlines() if ln.strip()]
        out = []
        for ln in reversed(lines[-limit:]):
            try:
                out.append(json.loads(ln))
            except Exception:
                pass
        return {"entries": out, "count": len(out)}

    def transition_item(self, payload: dict[str, Any]) -> dict[str, Any]:
        item_id = str(payload.get("item_id") or "").strip()
        to_state = str(payload.get("to_state") or "").strip()
        reviewer = str(payload.get("reviewer") or "").strip()
        notes = str(payload.get("notes") or "").strip()
        checklist = payload.get("checklist") or {}
        verified_expected = str(payload.get("verified_expected") or "").strip()

        if not item_id:
            raise ValueError("item_id is required.")
        if to_state not in VALID_STATES:
            raise ValueError(f"Invalid target state: {to_state}")
        if not reviewer:
            raise ValueError("يرجى إدخال اسم الأستاذ / المراجع لتوثيق القرار.")

        all_items = {it["id"]: it for it in self._load_all_items()}
        if item_id not in all_items:
            raise ValueError(f"Item not found: {item_id}")

        item = all_items[item_id]
        from_state = item.get("gate", "draft")
        effective_expected = verified_expected or str(item.get("expected") or "").strip()

        # Strict Publish Guardrail
        if to_state == "published":
            required_checks = ("math_ok", "mapping_ok", "rubric_ok", "language_ok")
            missing = [k for k in required_checks if not checklist.get(k)]
            if missing:
                raise ValueError("لا يمكن النشر قبل تأكيد بنود قائمة التحقق الأربعة (الصحة الرياضية، الربط بالمهارات، سلم التنقيط، سلامة الصياغة).")
            if not effective_expected or "PENDING_TEACHER" in effective_expected:
                raise ValueError("لا يمكن نشر تمرين قبل كتابة الحل النموذجي المُتحقَّق منه (Expected Solution).")

        if to_state == "rejected" and not notes:
            raise ValueError("يرجى توثيق سبب الرفض في حقل الملاحظات.")

        now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        overrides = load_qa_overrides(self.root)
        overrides[item_id] = {
            "gate": to_state,
            "reviewer": reviewer,
            "reviewed_at": now,
            "notes": notes,
            "checklist": checklist,
            "verified_expected": verified_expected or overrides.get(item_id, {}).get("verified_expected", ""),
        }
        tmp = self.overrides_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(overrides, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(self.overrides_path)

        entry = {
            "timestamp": now,
            "item_id": item_id,
            "grade": item.get("grade"),
            "from_state": from_state,
            "to_state": to_state,
            "reviewer": reviewer,
            "notes": notes,
            "checklist": checklist,
        }
        with self.audit_log_path.open("a", encoding="utf-8") as af:
            af.write(json.dumps(entry, ensure_ascii=False) + "\n")

        return {"status": "updated", "entry": entry}
