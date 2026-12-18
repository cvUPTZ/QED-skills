import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load Algerian curriculum skill catalog (1AP–3AS) once at startup for accurate skill tagging
interface SkillCatalogNode {
  id: string;
  g: string;
  d: string;
  name: string;
}

const VALID_SKILL_IDS = new Set<string>();
const SKILLS_BY_GRADE = new Map<string, string[]>();
let COMPACT_SKILL_SUMMARY = '';

function loadCurriculumCatalog(): void {
  try {
    const graphPath = path.resolve(__dirname, 'src/data/curriculumGraph.json');
    if (!fs.existsSync(graphPath)) return;
    const raw = JSON.parse(fs.readFileSync(graphPath, 'utf8')) as {
      D?: { nodes?: SkillCatalogNode[] };
    };
    const nodes = raw?.D?.nodes ?? [];
    for (const node of nodes) {
      if (!node?.id || !node?.g) continue;
      VALID_SKILL_IDS.add(node.id);
      const list = SKILLS_BY_GRADE.get(node.g) ?? [];
      list.push(`${node.id}: ${node.name}`);
      SKILLS_BY_GRADE.set(node.g, list);
    }
    const summaryParts: string[] = [];
    for (const [grade, entries] of SKILLS_BY_GRADE.entries()) {
      summaryParts.push(`[${grade}]\n${entries.join('\n')}`);
    }
    COMPACT_SKILL_SUMMARY = summaryParts.join('\n\n');
  } catch {
    // Non-fatal: server still operates even if catalog file is missing
  }
}

loadCurriculumCatalog();

function detectGradeFromHint(fileName: string, gradeHint?: string, folderPath?: string): string | null {
  const explicit = (gradeHint || '').trim().toUpperCase();
  if (SKILLS_BY_GRADE.has(explicit)) return explicit;

  const combined = `${folderPath || ''} ${fileName}`.toUpperCase();
  const match = combined.match(/\b([1-5]AP|[1-4]AM|[1-3]AS)\b/);
  if (match && SKILLS_BY_GRADE.has(match[1])) return match[1];
  if (/\bBEM\b|شهادة التعليم المتوسط/.test(combined)) return '4AM';
  if (/\bBAC\b|بكالوريا/.test(combined)) return '3AS';
  return null;
}

function buildSkillReferenceBlock(detectedGrade: string | null): string {
  if (detectedGrade && SKILLS_BY_GRADE.has(detectedGrade)) {
    const order = ['1AP', '2AP', '3AP', '4AP', '5AP', '1AM', '2AM', '3AM', '4AM', '1AS', '2AS', '3AS'];
    const idx = order.indexOf(detectedGrade);
    const gradesToInclude = [detectedGrade];
    if (idx > 0) gradesToInclude.push(order[idx - 1]);
    if (idx > 1) gradesToInclude.push(order[idx - 2]);
    return gradesToInclude
      .map((g) => `[${g}]\n${(SKILLS_BY_GRADE.get(g) ?? []).join('\n')}`)
      .join('\n\n');
  }
  return COMPACT_SKILL_SUMMARY;
}

const DECORTICATE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    documentSummary: {
      type: 'string',
      description: 'Brief Arabic title/summary of the exam PDF (grade, term, year, source).',
    },
    detectedGrade: {
      type: 'string',
      description: 'Detected Algerian grade code such as 4AM, 3AM, 2AM, 1AM, 1AS, 2AS, 3AS, or 5AP.',
    },
    exercises: {
      type: 'array',
      description: 'All math exercises and integrative situations (الوضعية الإدماجية) extracted from the PDF.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Unique exercise ID like DZX-4AM-E01.' },
          level: { type: 'string', description: 'Short Arabic source/level label e.g. dzexams · 4AM ف1.' },
          chapter: { type: 'string', description: 'Short Arabic math topic e.g. الجذور و PGCD أو طالس.' },
          indexLabel: { type: 'string', description: 'Concise Arabic index label with points.' },
          title: { type: 'string', description: 'Arabic title of the exercise.' },
          points: { type: 'number', description: 'Total points for this exercise (e.g. 3 or 8).' },
          statement: {
            type: 'string',
            description:
              'Complete Arabic statement of the exercise. Wrap mathematical formulas/expressions in <span dir=\'ltr\' class=\'math\'>...</span>.',
          },
          transferVariant: {
            type: 'string',
            description: 'A parallel Arabic transfer exercise with new numbers and its final answer.',
          },
          lanes: {
            type: 'array',
            description: 'Question lanes grouping step IDs by exam question.',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string', description: 'Question label like سؤال 1 or الجزء الأول.' },
                stepIds: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['label', 'stepIds'],
            },
          },
          steps: {
            type: 'array',
            description: 'Atomic pedagogical steps forming a valid acyclic dependency DAG.',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'Step ID S1, S2, S3...' },
                num: { type: 'string', description: 'Zero-padded step number 01, 02, 03...' },
                verb: {
                  type: 'string',
                  description:
                    'One canonical Arabic math verb: احسب | أوجد | عيّن | حلّ | بيّن | برهن | استنتج | اكتب | اجعل',
                },
                pts: { type: 'string', description: 'Points string like 0.75 ن or 1 ن.' },
                row: { type: 'integer', description: 'Vertical row index within its lane (0, 1, 2...).' },
                title: { type: 'string', description: 'Concise Arabic step title (4-8 words).' },
                result: { type: 'string', description: 'Exact mathematical result of this step.' },
                prereq: { type: 'string', description: 'Concise Arabic prerequisite concept name.' },
                skillId: {
                  type: 'string',
                  description: 'Exact Algerian curriculum skill ID from the provided catalog (e.g. 4AM-001).',
                },
                prereqSkillId: {
                  type: 'string',
                  description: 'Exact prerequisite curriculum skill ID from the catalog, or empty string.',
                },
                deps: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'List of prior step IDs this step depends on (strictly acyclic).',
                },
                iso: {
                  type: 'string',
                  description:
                    'Isolated entry prompt assuming prior step results (to bypass error cascade), or empty string if deps is empty.',
                },
                clue: { type: 'string', description: 'What wording/structure in the exercise triggers this method.' },
                alternatives: { type: 'string', description: 'Valid alternative method if any.' },
                trap: { type: 'string', description: 'Most common Algerian student mistake on this step.' },
                probe: {
                  type: 'string',
                  description: '1-minute discriminating diagnostic micro-question with its short answer.',
                },
                hints: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Exactly 4 progressive Arabic hints: 1) توجيه الانتباه 2) اختيار الأداة 3) الخطوة الموالية 4) مثال موازٍ.',
                },
              },
              required: [
                'id',
                'num',
                'verb',
                'pts',
                'row',
                'title',
                'result',
                'prereq',
                'skillId',
                'deps',
                'clue',
                'trap',
                'probe',
                'hints',
              ],
            },
          },
        },
        required: ['id', 'level', 'chapter', 'title', 'points', 'statement', 'transferVariant', 'lanes', 'steps'],
      },
    },
  },
  required: ['documentSummary', 'detectedGrade', 'exercises'],
};

const MAX_PDF_BASE64_LEN = 24 * 1024 * 1024; // ~18MB binary PDF cap

function sanitizePlainString(val: unknown, maxLen = 4000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '26mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getGeminiClient()),
      skillsLoaded: VALID_SKILL_IDS.size,
    });
  });

  app.post('/api/decorticate-pdf', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'مفتاح Gemini API غير مهيّأ على الخادم. يُرجى التحقق من Settings > Secrets في AI Studio.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const rawBase64 = typeof body?.pdfBase64 === 'string' ? body.pdfBase64.trim() : '';
    const fileName = sanitizePlainString(body?.fileName, 220) || 'dzexams.pdf';
    const gradeHint = sanitizePlainString(body?.gradeHint, 20);
    const folderPath = sanitizePlainString(body?.folderPath, 300);
    const driveFileId = sanitizePlainString(body?.driveFileId, 160);

    if (!rawBase64) {
      res.status(400).json({ error: 'محتوى ملف PDF مفقود.' });
      return;
    }
    if (rawBase64.length > MAX_PDF_BASE64_LEN) {
      res.status(413).json({ error: 'حجم ملف PDF يتجاوز الحد المسموح به (18 ميغابايت).' });
      return;
    }

    // Strip optional data-URI prefix and verify PDF magic header (%PDF-)
    const cleanBase64 = rawBase64.replace(/^data:application\/pdf;base64,/, '');
    let headerAscii = '';
    try {
      headerAscii = Buffer.from(cleanBase64.slice(0, 32), 'base64').toString('ascii');
    } catch {
      res.status(400).json({ error: 'ترميز base64 غير صالح لملف PDF.' });
      return;
    }
    if (!headerAscii.startsWith('%PDF-')) {
      res.status(400).json({ error: 'الملف المرسل ليس ملف PDF صالحاً.' });
      return;
    }

    const detectedGrade = detectGradeFromHint(fileName, gradeHint, folderPath);
    const skillReference = buildSkillReferenceBlock(detectedGrade);
    const slugPrefix =
      fileName
        .replace(/\.pdf$/i, '')
        .replace(/[^a-zA-Z0-9]+/g, '')
        .slice(0, 8)
        .toUpperCase() || 'DZX';

    const systemInstruction = [
      'أنت خبير بيداغوجي جزائري في ديداكتيك الرياضيات لمنصة QED — استوديو الرياضيات (المنهاج الجزائري 1AP–3AS).',
      'مهمتك: قراءة ملف PDF لامتحان/فرض رياضيات من مجلد dzexams وتفكيك (Décortiquer) جميع التمارين والوضعية الإدماجية إلى خطوات ذرّية دقيقة وفق بنية QED الرسمية.',
      'قواعد صارمة:',
      '1. اكتب كل النصوص باللغة العربية الفصحى التعليمية الجزائرية الدقيقة (باستثناء الرموز والمعادلات الرياضية داخل <span dir=\'ltr\' class=\'math\'>...</span>).',
      '2. استخرج جميع التمارين الموجودة في الموضوع (التمرين 1، 2، 3، 4، والوضعية الإدماجية إن وُجدت). إذا احتوى الملف على التصحيح النموذجي فاستخدم نتائجه المضبوطة؛ وإن لم يحتوِ على تصحيح فاحسب النتائج الصحيحة بدقة رياضية تامة.',
      '3. يجب أن تشكّل خطوات كل تمرين (S1, S2, ...) مخططاً لا دورياً (DAG) مضبوط التبعيات (deps)، وأن تندرج كل خطوة ضمن المسار المناسب في lanes.',
      '4. اختر لكل خطوة فعلاً رياضياً معتمداً من: احسب، أوجد، عيّن، حلّ، بيّن، برهن، استنتج، اكتب، اجعل.',
      '5. اربط كل خطوة بمعرّف المهارة الحقيقي (skillId) ومعرّف المهارة القبلية (prereqSkillId) من دليل مهارات QED المرفق أدناه بدقة.',
      '6. زوّد كل خطوة بفخ شائع (trap)، مسبار فارق في دقيقة واحدة مع إجابته (probe)، مدخل معزول (iso) عند وجود تبعيات، و4 تلميحات متدرجة (انتباه، استراتيجية، الخطوة الموالية، مثال موازٍ).',
      '7. استخدم معرّفات تمارين فريدة تبدأ بـ DZX-' + slugPrefix + '-E01, E02...',
      '',
      '=== دليل مهارات المنهاج الجزائري (QED Skill Catalog) ===',
      skillReference,
    ].join('\n');

    const userPrompt = [
      `اسم الملف: ${fileName}`,
      folderPath ? `المجلد في Google Drive: ${folderPath}` : '',
      detectedGrade ? `المستوى المرجّح: ${detectedGrade}` : 'حدّد المستوى الدراسي الجزائري تلقائياً من محتوى الملف.',
      'قم باستخراج وتفكيك كل التمارين في ملف PDF المرفق وإرجاع JSON مطابق للمخطط المطلوب فقط.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: systemInstruction,
        input: [
          {
            type: 'document',
            mime_type: 'application/pdf',
            data: cleanBase64,
          },
          {
            type: 'text',
            text: userPrompt,
          },
        ],
        generation_config: {
          thinking_level: 'medium',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DECORTICATE_JSON_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'لم يُرجع نموذج الذكاء الاصطناعي بيانات صالحة من هذا الملف.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        documentSummary?: string;
        detectedGrade?: string;
        exercises?: Array<Record<string, unknown>>;
      };

      const rawList = Array.isArray(parsed.exercises) ? parsed.exercises : [];
      const exercises = rawList.map((ex, idx) => {
        const lanesRaw = Array.isArray(ex.lanes) ? ex.lanes : [];
        const normalizedLanes: Array<[string, string[]]> = lanesRaw
          .map((lane) => {
            if (Array.isArray(lane) && lane.length === 2) {
              return [String(lane[0]), Array.isArray(lane[1]) ? lane[1].map(String) : []] as [
                string,
                string[],
              ];
            }
            if (lane && typeof lane === 'object') {
              const lObj = lane as Record<string, unknown>;
              return [
                String(lObj.label || 'السؤال'),
                Array.isArray(lObj.stepIds) ? lObj.stepIds.map(String) : [],
              ] as [string, string[]];
            }
            return null;
          })
          .filter((item): item is [string, string[]] => Boolean(item && item[1].length > 0));

        const rawSteps = Array.isArray(ex.steps) ? (ex.steps as Array<Record<string, unknown>>) : [];
        const normalizedSteps = rawSteps.map((st, sIdx) => {
          const candSkill = typeof st.skillId === 'string' ? st.skillId.trim() : '';
          const candPrereq = typeof st.prereqSkillId === 'string' ? st.prereqSkillId.trim() : '';
          return {
            id: typeof st.id === 'string' && st.id.trim() ? st.id.trim() : `S${sIdx + 1}`,
            num: typeof st.num === 'string' && st.num.trim() ? st.num.trim() : String(sIdx + 1).padStart(2, '0'),
            verb: typeof st.verb === 'string' && st.verb.trim() ? st.verb.trim() : 'احسب',
            pts: typeof st.pts === 'string' && st.pts.trim() ? st.pts.trim() : '1 ن',
            row: typeof st.row === 'number' && Number.isFinite(st.row) ? st.row : 0,
            title: typeof st.title === 'string' ? st.title.trim() : `خطوة ${sIdx + 1}`,
            result: typeof st.result === 'string' ? st.result.trim() : '',
            prereq: typeof st.prereq === 'string' ? st.prereq.trim() : '',
            skillId: VALID_SKILL_IDS.has(candSkill) ? candSkill : undefined,
            prereqSkillId: VALID_SKILL_IDS.has(candPrereq) ? candPrereq : null,
            deps: Array.isArray(st.deps) ? st.deps.map(String) : [],
            iso: typeof st.iso === 'string' && st.iso.trim() ? st.iso.trim() : null,
            clue: typeof st.clue === 'string' ? st.clue.trim() : '',
            alternatives: typeof st.alternatives === 'string' ? st.alternatives.trim() : '',
            trap: typeof st.trap === 'string' ? st.trap.trim() : '',
            probe: typeof st.probe === 'string' ? st.probe.trim() : '',
            hints: Array.isArray(st.hints) ? st.hints.map((h) => String(h).trim()).filter(Boolean) : [],
          };
        });

        return {
          id:
            typeof ex.id === 'string' && ex.id.trim()
              ? ex.id.trim()
              : `DZX-${slugPrefix}-E${String(idx + 1).padStart(2, '0')}`,
          level:
            typeof ex.level === 'string' && ex.level.trim()
              ? ex.level.trim()
              : `dzexams · ${parsed.detectedGrade || detectedGrade || 'رياضيات'}`,
          chapter: typeof ex.chapter === 'string' && ex.chapter.trim() ? ex.chapter.trim() : 'تمارين dzexams',
          indexLabel:
            typeof ex.indexLabel === 'string' && ex.indexLabel.trim()
              ? ex.indexLabel.trim()
              : `${fileName.replace(/\.pdf$/i, '')} · ${String(ex.title || `تمرين ${idx + 1}`)}`,
          title: typeof ex.title === 'string' && ex.title.trim() ? ex.title.trim() : `تمرين ${idx + 1}`,
          points: typeof ex.points === 'number' && Number.isFinite(ex.points) ? ex.points : 3,
          statement: typeof ex.statement === 'string' ? ex.statement.trim() : '',
          transferVariant: typeof ex.transferVariant === 'string' ? ex.transferVariant.trim() : '',
          sourceFile: fileName,
          sourceDriveId: driveFileId || undefined,
          lanes: normalizedLanes.length > 0 ? normalizedLanes : undefined,
          steps: normalizedSteps,
        };
      });

      res.json({
        documentSummary: parsed.documentSummary || fileName,
        detectedGrade: parsed.detectedGrade || detectedGrade || '',
        sourceFile: fileName,
        exercises,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذّر تحليل ملف PDF عبر Gemini.';
      const statusMatch = msg.match(/\b(400|403|404|429|500|503)\b/);
      const status = statusMatch ? Number(statusMatch[1]) : 500;
      if (status === 403 || status === 400) {
        res.status(status).json({
          error: `تعذّر الاتصال بـ Gemini API (${status}). يُرجى التحقق من المفتاح في Settings > Secrets. (${msg})`,
        });
        return;
      }
      if (status === 429) {
        res.status(429).json({
          error: 'تم تجاوز حد الطلبات المؤقت لـ Gemini API (429). انتظر قليلاً ثم أعد المحاولة.',
        });
        return;
      }
      res.status(500).json({ error: msg });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QED Studio server running on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
