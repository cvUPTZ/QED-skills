#!/usr/bin/env python3
"""
Local QED Studio Server (Voice + Skill Universe + Skill Cards + Exam Generator)
===============================================================================
    pip install edge-tts
    python server.py

Endpoints:
    http://localhost:8765/       -> QED Skill Universe (1AP -> 3AS BAC)
    http://localhost:8765/cards  -> QED Skill Cards (63x88 mm & 9-up A4 Duplex)
    http://localhost:8765/exam   -> QED Exam Generator (A4 Student + Teacher Key)

Keep server.py, exam_engine.py, QED_Skill_Universe_voice.html, QED_Skill_Cards.html,
QED_Exam_Generator.html, and *-unit-*-package.json in the same folder.
"""
import asyncio
import hashlib
import json
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

try:
    import edge_tts
except ImportError:
    edge_tts = None

try:
    from exam_engine import QEDExamEngine, PublicationGateBlockedError
except ImportError:
    QEDExamEngine = None
    PublicationGateBlockedError = RuntimeError

try:
    from learning_path_planner import QEDLearningPathPlanner, PathPublicationGateError
except ImportError:
    QEDLearningPathPlanner = None
    PathPublicationGateError = RuntimeError

try:
    from qa_review_engine import QEDQAReviewEngine
except ImportError:
    QEDQAReviewEngine = None

HERE = Path(__file__).resolve().parent
CACHE = HERE / "tts_cache"
CACHE.mkdir(exist_ok=True)
VISUALS_DIR = HERE / "skill_visuals"
HOST, PORT = "0.0.0.0", 8765
PAGE = "QED_Skill_Universe_voice.html"
MAX_CHARS = 1500

_exam_engine = None
_exam_lock = threading.Lock()
_path_planner = None
_path_lock = threading.Lock()
_qa_engine = None
_qa_lock = threading.Lock()


def get_qa_engine():
    global _qa_engine
    if QEDQAReviewEngine is None:
        return None
    with _qa_lock:
        if _qa_engine is None:
            _qa_engine = QEDQAReviewEngine(HERE)
        return _qa_engine


def get_path_planner():
    global _path_planner
    if QEDLearningPathPlanner is None:
        return None
    with _path_lock:
        if _path_planner is None:
            _path_planner = QEDLearningPathPlanner(HERE)
        return _path_planner


def get_exam_engine():
    global _exam_engine
    if QEDExamEngine is None:
        return None
    with _exam_lock:
        if _exam_engine is None:
            _exam_engine = QEDExamEngine(HERE)
        return _exam_engine


async def _stream_audio(text, voice, rate, pitch, volume):
    if edge_tts is None:
        raise RuntimeError("Missing package. Run: pip install edge-tts")
    comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, volume=volume)
    buf = bytearray()
    async for m in comm.stream():
        if m["type"] == "audio":
            buf += m["data"]
    if len(buf) > 1000:
        return bytes(buf)
    raise RuntimeError("empty audio")


async def synth(text, voice, rate, pitch, volume):
    last = None
    for attempt in range(3):
        try:
            return await asyncio.wait_for(_stream_audio(text, voice, rate, pitch, volume), timeout=10.0)
        except Exception as e:
            last = e
            await asyncio.sleep(0.4 * (attempt + 1))
    raise last


async def list_voices():
    if edge_tts is None:
        return DEFAULT_VOICES
    vs = await edge_tts.list_voices()
    return [
        {"name": v["ShortName"], "gender": v["Gender"], "locale": v["Locale"]}
        for v in sorted(vs, key=lambda x: x["ShortName"])
        if v["Locale"].startswith("ar-") or v["Locale"] in ("en-US", "en-GB")
    ]


_voices_cache = None
DEFAULT_VOICES = [
    {"name": "ar-DZ-IsmaelNeural", "gender": "Male", "locale": "ar-DZ"},
    {"name": "ar-DZ-AminaNeural", "gender": "Female", "locale": "ar-DZ"},
    {"name": "ar-SA-HamedNeural", "gender": "Male", "locale": "ar-SA"},
    {"name": "ar-SA-ZariyahNeural", "gender": "Female", "locale": "ar-SA"},
    {"name": "ar-MA-JamalNeural", "gender": "Male", "locale": "ar-MA"},
    {"name": "ar-TN-HediNeural", "gender": "Male", "locale": "ar-TN"},
    {"name": "ar-EG-ShakirNeural", "gender": "Male", "locale": "ar-EG"},
    {"name": "en-US-AndrewNeural", "gender": "Male", "locale": "en-US"},
]


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _send(self, code, body=b"", ctype="application/json"):
        try:
            self.send_response(code)
            self._cors()
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if body:
                self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def do_OPTIONS(self):
        self._send(204)

    def do_GET(self):
        global _voices_cache
        req_path = urlsplit(self.path).path
        if req_path in ("/", "/index.html", "/" + PAGE):
            page = HERE / PAGE
            if page.exists():
                self._send(200, page.read_bytes(), "text/html; charset=utf-8")
            else:
                self._send(404, f"{PAGE} must be in the same folder as server.py".encode(), "text/plain")
        elif req_path in ("/cards", "/cards/", "/QED_Skill_Cards.html"):
            cpage = HERE / "QED_Skill_Cards.html"
            if cpage.exists():
                self._send(200, cpage.read_bytes(), "text/html; charset=utf-8")
            else:
                self._send(404, b"QED_Skill_Cards.html not found", "text/plain")
        elif req_path in ("/exam", "/exam/", "/QED_Exam_Generator.html"):
            epage = HERE / "QED_Exam_Generator.html"
            if epage.exists():
                self._send(200, epage.read_bytes(), "text/html; charset=utf-8")
            else:
                self._send(404, b"QED_Exam_Generator.html not found", "text/plain")
        elif req_path in ("/path", "/path/", "/QED_Learning_Path.html"):
            ppage = HERE / "QED_Learning_Path.html"
            if ppage.exists():
                self._send(200, ppage.read_bytes(), "text/html; charset=utf-8")
            else:
                self._send(404, b"QED_Learning_Path.html not found", "text/plain")
        elif req_path == "/api/path/skills":
            planner = get_path_planner()
            if planner is None:
                self._send(500, json.dumps({"error": "learning_path_planner.py not found"}).encode())
            else:
                self._send(200, json.dumps(planner.get_skills_catalog(), ensure_ascii=False).encode("utf-8"))
        elif req_path in ("/qa", "/qa/", "/QED_QA_Review.html"):
            qpage = HERE / "QED_QA_Review.html"
            if qpage.exists():
                self._send(200, qpage.read_bytes(), "text/html; charset=utf-8")
            else:
                self._send(404, b"QED_QA_Review.html not found", "text/plain")
        elif req_path in ("/poster", "/poster/"):
            candidates = (
                list(HERE.glob("*-editorial-poster-ar.html"))
                + list(HERE.glob("*/*-editorial-poster-ar.html"))
                + list(HERE.glob("*-master-viz-v3.html"))
            )
            if candidates:
                self._send(200, sorted(candidates)[0].read_bytes(), "text/html; charset=utf-8")
            else:
                self._send(404, b"No editorial poster HTML found", "text/plain")
        elif req_path == "/api/qa/queue":
            qa = get_qa_engine()
            if qa is None:
                self._send(500, json.dumps({"error": "qa_review_engine.py not found"}).encode())
            else:
                qs = parse_qs(urlsplit(self.path).query)
                g = (qs.get("grade") or ["ALL"])[0]
                st = (qs.get("state") or ["ALL"])[0]
                src = (qs.get("source") or ["ALL"])[0]
                self._send(200, json.dumps(qa.get_queue(grade=g, state=st, source=src), ensure_ascii=False).encode("utf-8"))
        elif req_path == "/api/qa/audit":
            qa = get_qa_engine()
            if qa is None:
                self._send(500, json.dumps({"error": "qa_review_engine.py not found"}).encode())
            else:
                self._send(200, json.dumps(qa.get_audit_log(), ensure_ascii=False).encode("utf-8"))
        elif req_path == "/api/exam/catalog":
            eng = get_exam_engine()
            if eng is None:
                self._send(500, json.dumps({"error": "exam_engine.py not found"}).encode())
            else:
                self._send(200, json.dumps(eng.get_catalog(), ensure_ascii=False).encode("utf-8"))
        elif req_path == "/data/skills.json":
            page = HERE / PAGE
            if not page.exists():
                self._send(404, b"universe html not found", "text/plain")
                return
            import re
            txt = page.read_text(encoding="utf-8")
            dec = json.JSONDecoder()
            def extract_json(prefix, default):
                idx = txt.find(prefix)
                if idx == -1:
                    return default
                try:
                    val, _ = dec.raw_decode(txt, idx + len(prefix))
                    return val
                except Exception:
                    return default
            m_gr = re.search(r"const GR=(\[.*?\]);", txt)
            payload = {
                "D": extract_json("const D=", {"nodes": [], "edges": []}),
                "ACT": extract_json("const ACT=", []),
                "STP": extract_json(",STP=", []) or extract_json("const STP=", []),
                "GR": json.loads(m_gr.group(1).replace("'", '"')) if m_gr else [],
            }
            self._send(200, json.dumps(payload, ensure_ascii=False).encode("utf-8"))
        elif req_path == "/visuals/all.json":
            merged = {}
            if VISUALS_DIR.is_dir():
                for fp in sorted(VISUALS_DIR.glob("*.json")):
                    try:
                        merged.update(json.loads(fp.read_text(encoding="utf-8")))
                    except Exception:
                        pass
            self._send(200, json.dumps(merged, ensure_ascii=False).encode("utf-8"))
        elif req_path == "/visuals/qed_studio.css":
            fp = VISUALS_DIR / "qed_studio.css"
            if fp.is_file():
                self._send(200, fp.read_bytes(), "text/css; charset=utf-8")
            else:
                self._send(404, b"not found", "text/plain")
        elif req_path in (
            "/visuals/diag_engine.js",
            "/visuals/math_render.js",
            "/visuals/path_viz.js",
            "/visuals/plan_viz.js",
        ):
            fp = VISUALS_DIR / Path(req_path).name
            if fp.is_file():
                self._send(200, fp.read_bytes(), "application/javascript; charset=utf-8")
            else:
                self._send(404, b"not found", "text/plain")
        elif req_path == "/visuals/svg-index.json":
            svg_dir = VISUALS_DIR / "svg"
            ids = sorted(p.stem for p in svg_dir.glob("*.svg")) if svg_dir.is_dir() else []
            self._send(200, json.dumps(ids).encode("utf-8"))
        elif req_path.startswith("/visuals/svg/") and req_path.endswith(".svg"):
            name = Path(req_path).name
            fp = VISUALS_DIR / "svg" / name
            if fp.is_file():
                self._send(200, fp.read_bytes(), "image/svg+xml; charset=utf-8")
            else:
                self._send(404, b"not found", "text/plain")
        elif req_path == "/favicon.ico":
            self._send(204, b"", "image/x-icon")
        elif req_path == "/voices":
            try:
                if _voices_cache is None:
                    _voices_cache = asyncio.run(list_voices())
                self._send(200, json.dumps(_voices_cache).encode())
            except Exception:
                self._send(200, json.dumps(DEFAULT_VOICES).encode())
        else:
            self._send(404, b"not found", "text/plain")

    def do_POST(self):
        req_path = urlsplit(self.path).path

        if req_path == "/api/qa/transition":
            qa = get_qa_engine()
            if qa is None:
                return self._send(500, json.dumps({"error": "qa_review_engine.py not found"}).encode())
            try:
                n = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(n) or b"{}")
                res = qa.transition_item(body)
                # Live-reload exam & path engines so newly published/rejected gates take effect immediately
                eng = get_exam_engine()
                if eng is not None and hasattr(eng, "reload"):
                    eng.reload()
                pl = get_path_planner()
                if pl is not None and hasattr(pl, "reload"):
                    pl.reload()
                return self._send(200, json.dumps(res, ensure_ascii=False).encode("utf-8"))
            except Exception as e:
                return self._send(400, json.dumps({"error": str(e)}, ensure_ascii=False).encode("utf-8"))

        if req_path == "/api/path/suggest":
            planner = get_path_planner()
            if planner is None:
                return self._send(500, json.dumps({"error": "learning_path_planner.py not found"}).encode())
            try:
                n = int(self.headers.get("Content-Length", "0"))
                req_body = json.loads(self.rfile.read(n) or b"{}")
                plan = planner.suggest_path(req_body)
                return self._send(200, json.dumps(plan, ensure_ascii=False).encode("utf-8"))
            except PathPublicationGateError as e:
                return self._send(403, json.dumps({"error": str(e), "code": "PUBLICATION_GATE_BLOCKED"}, ensure_ascii=False).encode("utf-8"))
            except Exception as e:
                return self._send(400, json.dumps({"error": str(e)}, ensure_ascii=False).encode("utf-8"))

        if req_path == "/api/exam/generate":
            eng = get_exam_engine()
            if eng is None:
                return self._send(500, json.dumps({"error": "exam_engine.py not found"}).encode())
            try:
                n = int(self.headers.get("Content-Length", "0"))
                blueprint = json.loads(self.rfile.read(n) or b"{}")
                exam = eng.generate_exam(blueprint)
                return self._send(200, json.dumps(exam, ensure_ascii=False).encode("utf-8"))
            except PublicationGateBlockedError as e:
                return self._send(403, json.dumps({"error": str(e), "code": "PUBLICATION_GATE_BLOCKED"}, ensure_ascii=False).encode("utf-8"))
            except Exception as e:
                return self._send(400, json.dumps({"error": str(e)}, ensure_ascii=False).encode("utf-8"))

        if req_path != "/tts":
            return self._send(404, b"not found", "text/plain")
        try:
            n = int(self.headers.get("Content-Length", "0"))
            req = json.loads(self.rfile.read(n) or b"{}")
            text = (req.get("text") or "").strip()[:MAX_CHARS]
            if not text:
                return self._send(400, json.dumps({"error": "empty text"}).encode())
            voice = req.get("voice") or "ar-DZ-IsmaelNeural"
            rate = req.get("rate") or "+0%"
            pitch = req.get("pitch") or "+0Hz"
            volume = req.get("volume") or "+0%"

            key = hashlib.sha1(f"{voice}|{rate}|{pitch}|{volume}|{text}".encode("utf-8")).hexdigest()
            f = CACHE / f"{key}.mp3"
            if f.exists() and f.stat().st_size > 1000:
                return self._send(200, f.read_bytes(), "audio/mpeg")

            audio = asyncio.run(synth(text, voice, rate, pitch, volume))
            tmp = f.with_suffix(f".{threading.get_ident()}.tmp")
            try:
                tmp.write_bytes(audio)
                tmp.replace(f)
            finally:
                if tmp.exists():
                    try:
                        tmp.unlink()
                    except OSError:
                        pass
            self._send(200, audio, "audio/mpeg")
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        except Exception as e:
            self._send(500, json.dumps({"error": str(e)}).encode())

    def log_message(self, fmt, *args):
        pass


class QEDHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    print(f"QED Studio Server running:")
    print(f"  Universe -> http://localhost:{PORT}/")
    print(f"  Cards    -> http://localhost:{PORT}/cards")
    print(f"  Exams    -> http://localhost:{PORT}/exam")
    print(f"  Path     -> http://localhost:{PORT}/path")
    print(f"  QA Gate  -> http://localhost:{PORT}/qa")
    print(f"  Poster   -> http://localhost:{PORT}/poster")
    print("(Ctrl+C to stop)")
    try:
        QEDHTTPServer((HOST, PORT), Handler).serve_forever()
    except KeyboardInterrupt:
        pass
