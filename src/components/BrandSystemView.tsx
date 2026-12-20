import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Grid,
  Info,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BRAND_QA_AUDIT_ITEMS,
  BRAND_STRATEGY_FOUNDATION,
  PHASE13_ANTI_SLOP_STANDARD,
  QED_COLOR_TOKENS,
  QED_MOTION_TOKENS,
  QED_RADIUS_SCALE,
  QED_SPACING_SCALE,
  QED_TYPE_SCALE,
  generateDesignTokensCss,
  generateDesignTokensJson,
} from '../design-system/tokens';
import {
  BrandLogoTone,
  BrandLogoVariant,
  QEDBrandMark,
  QEDSymbolSvg,
  buildQEDLogoSvgString,
} from './QEDBrandMark';
import { MiniVerbBadgeSvg } from './DecortiqueurGraphs';
import { ACTION_FAMILIES, ActionFamily } from '../lib/decortiqueur';

export type BrandSubTab =
  | 'strategy'
  | 'logo'
  | 'type-color'
  | 'ui-graphic'
  | 'tokens-qa'
  | 'anti-slop';

interface BrandSystemViewProps {
  subTab: BrandSubTab;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const CHAPTER_HEADERS: Record<BrandSubTab, { kicker: string; title: string; lead: string }> = {
  strategy: {
    kicker: 'المرحلتان 01–02 · الاستراتيجية والتوجه الفني',
    title: 'الهوية البصرية ونظام التصميم — التأسيس الاستراتيجي',
    lead: 'الأساس الفكري والمنهجي لعلامة QED: التموضع، الشخصية التحريرية، المرجعية السويسرية، والقواعد الحاكمة لكل قرار بصري.',
  },
  logo: {
    kicker: 'المرحلة 03 · هندسة الشعار والوسم',
    title: 'نظام الشعار الهندسي (Halmos Proof Grid 8×8)',
    lead: 'شعار مبني على مربع الإثبات الرياضي (∎) داخل شبكة سويسرية 8×8 وحدات، قابل للتصغير حتى 16px وللتصدير الفوري بصيغة SVG.',
  },
  'type-color': {
    kicker: 'المرحلتان 04–05 · الطباعة وهندسة اللون',
    title: 'نظام الطباعة ثنائية الاتجاه وبنية الألوان 60–30–10',
    lead: 'تكامل IBM Plex Sans Arabic مع IBM Plex Mono المعزول للرموز الرياضية، ونظام لوني مضبوط بالتباين WCAG AA/AAA.',
  },
  'ui-graphic': {
    kicker: 'المراحل 06–08 · اللغة البصرية ومواصفات المكونات',
    title: 'المفردات الهندسية وهوية مكونات واجهة التطبيق',
    lead: 'مقياس الانحناءات، أشكال الأفعال الرياضية، وعينات حيّة تفاعلية للأزرار والحقول والجداول والتنبيهات في جميع حالاتها.',
  },
  'tokens-qa': {
    kicker: 'المراحل 09–12 · التوكنز والحركة والتطبيقات والتدقيق',
    title: 'التنفيذ التقني، لغة الحركة، التطبيقات، ومراقبة الجودة',
    lead: 'ملفات التوكنز الجاهزة للإنتاج (JSON / CSS)، مختبر الحركة الوظيفية، نماذج التطبيقات الحقيقية، ومصفوفة التدقيق النهائي.',
  },
  'anti-slop': {
    kicker: 'المرحلة 13 · معيار النزاهة البصرية والتوجيه الفني البشري',
    title: 'معيار مقاومة القوالب الآلية واختبار الرفض التصميمي',
    lead: 'دستور المراجعة النقدية لـ QED: حظر الكليشيهات النمطية للذكاء الاصطناعي وواجهات SaaS المكررة، وترجمة مبادئ التصميم البشري مع اختبار رفض تفاعلي من 10 أسئلة.',
  },
};

export const BrandSystemView: React.FC<BrandSystemViewProps> = ({ subTab }) => {
  // Logo workbench states
  const [showGrid, setShowGrid] = useState(true);
  const [showClearSpace, setShowClearSpace] = useState(true);
  const [logoScale, setLogoScale] = useState<number>(128);
  const [logoTone, setLogoTone] = useState<BrandLogoTone>('full');

  // Typography & color states
  const [paletteTheme, setPaletteTheme] = useState<'light' | 'dark'>('light');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bidiInputAr, setBidiInputAr] = useState(
    'لإثبات أن المثلث ADM قائم في A نتحقق من أن النسبة'
  );
  const [bidiInputMath, setBidiInputMath] = useState('MB / MA = MC / MD = 1/2  ⇒  (AD) ∥ (BC)');

  // Interactive UI component specimen states
  const [specimenTab, setSpecimenTab] = useState<'all' | 'mastered' | 'gap'>('all');
  const [specimenInputState, setSpecimenInputState] = useState<'default' | 'error' | 'success'>(
    'default'
  );
  const [specimenLoading, setSpecimenLoading] = useState(false);
  const [specimenSwitch, setSpecimenSwitch] = useState(true);

  // Tokens & Motion lab states
  const [tokenFormat, setTokenFormat] = useState<'css' | 'json'>('css');
  const [motionPulseKey, setMotionPulseKey] = useState(0);
  const [simulateReducedMotion, setSimulateReducedMotion] = useState(false);

  // Phase 13 Interactive Rejection Test states
  const [auditScreenId, setAuditScreenId] = useState<string>('universe');
  const [rejectionAnswers, setRejectionAnswers] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const q of PHASE13_ANTI_SLOP_STANDARD.rejectionQuestions) {
      initial[q.id] = !q.failIfYes; // Defaults to honest verified QED answer
    }
    return initial;
  });

  const tokensJson = useMemo(() => generateDesignTokensJson(), []);
  const tokensCss = useMemo(() => generateDesignTokensCss(), []);

  const rejectionScore = useMemo(() => {
    let passed = 0;
    for (const q of PHASE13_ANTI_SLOP_STANDARD.rejectionQuestions) {
      const ans = rejectionAnswers[q.id];
      const ok = q.failIfYes ? ans === false : ans === true;
      if (ok) passed += 1;
    }
    return {
      passed,
      total: PHASE13_ANTI_SLOP_STANDARD.rejectionQuestions.length,
    };
  }, [rejectionAnswers]);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
  };

  const handleDownloadSvg = (variant: BrandLogoVariant, tone: BrandLogoTone) => {
    const svg = buildQEDLogoSvgString(variant, tone);
    downloadTextFile(`qed-logo-${variant}-${tone}.svg`, svg, 'image/svg+xml;charset=utf-8');
  };

  const hdr = CHAPTER_HEADERS[subTab];

  return (
    <div className="mx-auto max-w-[1260px] px-4 py-6 sm:px-6">
      {/* Editorial Chapter Masthead */}
      <header className="border-b-2 border-[#17161B] pb-4 dark:border-[#334155]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64606E] dark:text-[#94A3B8]">
          <span>{hdr.kicker}</span>
          <span className="font-mono-math">QED Visual Brand System · v2.0</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#17161B] sm:text-3xl dark:text-[#F3F4F6]">
          {hdr.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
          {hdr.lead}
        </p>
      </header>

      {/* ================================================================= */}
      {/* CHAPTER 1: STRATEGY & VISUAL ART DIRECTION (PHASES 01–02)         */}
      {/* ================================================================= */}
      {subTab === 'strategy' && (
        <div className="mt-8 space-y-10">
          {/* 1. Brand Positioning Grid */}
          <section>
            <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
              01. التموضع الاستراتيجي للعلامة
            </h2>
            <dl className="mt-4 divide-y divide-[#E2DDD2] border-y border-[#E2DDD2] text-sm dark:divide-[#242C40] dark:border-[#242C40]">
              {[
                ['الغاية (Purpose)', BRAND_STRATEGY_FOUNDATION.purpose],
                ['المهمة (Mission)', BRAND_STRATEGY_FOUNDATION.mission],
                ['الرؤية (Vision)', BRAND_STRATEGY_FOUNDATION.vision],
                ['وعد العلامة (Promise)', BRAND_STRATEGY_FOUNDATION.promise],
                ['التموضع السوقي (Positioning)', BRAND_STRATEGY_FOUNDATION.positioning],
              ].map(([label, text]) => (
                <div key={label} className="grid gap-2 py-3.5 sm:grid-cols-[210px_1fr] sm:gap-6">
                  <dt className="text-xs font-bold text-[#6C22A6] dark:text-[#C084FC]">{label}</dt>
                  <dd className="leading-relaxed text-[#17161B] dark:text-[#E6E9F0]">{text}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* 2. Brand Personality & Voice Guardrails */}
          <section>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                02. الشخصية التحريرية ونبرة التواصل
              </h2>
              <span className="text-xs text-[#64606E] dark:text-[#94A3B8]">
                النموذج الأصلي: <strong className="text-[#17161B] dark:text-[#F3F4F6]">{BRAND_STRATEGY_FOUNDATION.archetype.name}</strong>
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#64606E] dark:text-[#94A3B8]">
              {BRAND_STRATEGY_FOUNDATION.archetype.traits.map((t, i) => (
                <React.Fragment key={t}>
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <span className="font-semibold text-[#17161B] dark:text-[#E6E9F0]">{t}</span>
                </React.Fragment>
              ))}
            </div>

            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
                <div className="text-xs font-bold text-[#7C3AED] dark:text-[#C9A0F0]">
                  ما يجب أن توصله العلامة
                </div>
                <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#17161B] dark:text-[#E6E9F0]">
                  {BRAND_STRATEGY_FOUNDATION.archetype.communicate.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="font-mono-math mt-0.5 text-xs font-bold text-[#7C3AED] dark:text-[#C9A0F0]">
                        ✓
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
                <div className="text-xs font-bold text-[#B42318] dark:text-[#F87171]">
                  ما تمتنع عنه العلامة قطعياً
                </div>
                <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#17161B] dark:text-[#E6E9F0]">
                  {BRAND_STRATEGY_FOUNDATION.archetype.avoid.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="font-mono-math mt-0.5 text-xs font-bold text-[#B42318] dark:text-[#F87171]">
                        ✕
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* 3. Brand Attributes Matrix -> Visual Rules */}
          <section>
            <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
              03. ترجمة سمات العلامة إلى قرارات بصرية قابلة للتنفيذ
            </h2>
            <div className="mt-4 overflow-x-auto rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] dark:border-[#242C40] dark:bg-[#111624]">
              <table className="w-full min-w-[780px] border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-[#E2DDD2] bg-[#FAF8F3] text-[#64606E] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]">
                    <th className="px-4 py-3 font-bold">السمة</th>
                    <th className="px-3 py-3 font-bold">الطباعة</th>
                    <th className="px-3 py-3 font-bold">اللون</th>
                    <th className="px-3 py-3 font-bold">التكوين والأشكال</th>
                    <th className="px-3 py-3 font-bold">الحركة والوسائط</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DDD2] dark:divide-[#242C40]">
                  {BRAND_STRATEGY_FOUNDATION.attributes.map((attr) => (
                    <tr key={attr.name} className="align-top">
                      <td className="px-4 py-3 font-bold text-[#17161B] dark:text-[#F3F4F6]">
                        {attr.name}
                      </td>
                      <td className="px-3 py-3 leading-relaxed text-[#64606E] dark:text-[#CBD5E1]">
                        {attr.typography}
                      </td>
                      <td className="px-3 py-3 leading-relaxed text-[#64606E] dark:text-[#CBD5E1]">
                        {attr.color}
                      </td>
                      <td className="px-3 py-3 leading-relaxed text-[#64606E] dark:text-[#CBD5E1]">
                        {attr.composition} {attr.shapes}
                      </td>
                      <td className="px-3 py-3 leading-relaxed text-[#64606E] dark:text-[#CBD5E1]">
                        {attr.motion} {attr.imagery}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. Art Direction & Visual Signature */}
          <section>
            <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
              04. التوجه الفني والمرجعية التاريخية (المدرسة السويسرية × النشر العلمي)
            </h2>
            <div className="mt-4 grid gap-5 md:grid-cols-3">
              {[
                {
                  title: 'المدرسة السويسرية الدولية',
                  meta: 'الشبكة والانضباط',
                  desc: 'اعتماد الشبكة الرياضية الصارمة (4px / 8px)، التباين الطباعي النظيف، المحاذاة اليمينية الحادة، واستبدال الصناديق المكدسة بالخطوط الشعرية 1px.',
                },
                {
                  title: 'النشر العلمي للرياضيات (Monograph)',
                  meta: 'الورق والبرهان',
                  desc: 'استلهام خلفية الورق الأرشيفي (#FAF8F3) وحبر الطباعة العميق (#17161B) ورمز نهاية البرهان (Halmos ∎) لمنح القراءة الرياضية هيبة وهدوءاً.',
                },
                {
                  title: 'الوضوح المعلوماتي الوظيفي',
                  meta: 'التشخيص البصري',
                  desc: 'كل شكل ولون يحمل دلالة رياضية قابلة للقراءة الفورية: أشكال الأفعال، سلّم التلميحات الرباعي، وتدفق الأعمدة من اليمين لليسار حسب عمق الاعتماد.',
                },
              ].map((card) => (
                <article
                  key={card.title}
                  className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]"
                >
                  <div className="text-[11px] font-semibold text-[#6C22A6] dark:text-[#C084FC]">
                    {card.meta}
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                    {card.desc}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* CHAPTER 2: LOGO & BRAND MARK SYSTEM (PHASE 03)                    */}
      {/* ================================================================= */}
      {subTab === 'logo' && (
        <div className="mt-8 space-y-10">
          {/* Interactive Construction Grid Inspector */}
          <section className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-6 dark:border-[#242C40] dark:bg-[#111624]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DDD2] pb-4 dark:border-[#242C40]">
              <div>
                <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  البناء الهندسي للرمز الأساسي (شبكة 8×8 وحدات)
                </h2>
                <p className="mt-1 text-xs text-[#64606E] dark:text-[#94A3B8]">
                  إطار مفتوح بسماكة وحدة واحدة (1u) يحضن مربع الإثبات الرياضي Halmos (∎) بأبعاد
                  1.5u × 1.5u، مع منطقة أمان محيطية ثابتة (1u).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowGrid((g) => !g)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                    showGrid
                      ? 'border-[#6C22A6] bg-[#6C22A6] text-white dark:border-[#B779FF] dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                      : 'border-[#E2DDD2] bg-[#FAF8F3] text-[#17161B] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]'
                  }`}
                >
                  <Grid className="h-3.5 w-3.5" />
                  شبكة البناء 8×8
                </button>
                <button
                  type="button"
                  onClick={() => setShowClearSpace((c) => !c)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                    showClearSpace
                      ? 'border-[#17161B] bg-[#17161B] text-white dark:border-[#F3F4F6] dark:bg-[#F3F4F6] dark:text-[#0A0E1A]'
                      : 'border-[#E2DDD2] bg-[#FAF8F3] text-[#17161B] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]'
                  }`}
                >
                  منطقة الأمان (1u)
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadSvg('symbol', logoTone)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 text-xs font-semibold text-[#17161B] hover:border-[#6C22A6] hover:text-[#6C22A6] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
                >
                  <Download className="h-3.5 w-3.5" />
                  تنزيل SVG
                </button>
              </div>
            </div>

            <div className="mt-6 grid items-center gap-6 lg:grid-cols-[1fr_320px]">
              {/* Live Stage */}
              <div
                className={`flex min-h-[260px] flex-col items-center justify-center rounded-md border border-[#E2DDD2] p-8 transition-colors dark:border-[#242C40] ${
                  logoTone === 'full-dark' || logoTone === 'mono-white'
                    ? 'bg-[#0A0E1A]'
                    : 'bg-[#FAF8F3]'
                }`}
              >
                <QEDSymbolSvg
                  size={logoScale}
                  tone={logoTone}
                  asTile={logoTone === 'accent-tile'}
                  showGrid={showGrid}
                  showClearSpace={showClearSpace}
                />
                <div
                  className={`font-mono-math mt-4 text-[11px] ${
                    logoTone === 'full-dark' || logoTone === 'mono-white'
                      ? 'text-[#94A3B8]'
                      : 'text-[#64606E]'
                  }`}
                >
                  {logoScale}px × {logoScale}px · viewBox 0 0 64 64 · Minimum Print: 10mm · Digital:
                  16px
                </div>
              </div>

              {/* Controls */}
              <div className="space-y-5 text-xs">
                <div>
                  <div className="font-bold text-[#17161B] dark:text-[#F3F4F6]">اختبار الحجم الاستجابي</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[16, 24, 32, 64, 128, 176].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setLogoScale(sz)}
                        className={`font-mono-math rounded border px-2.5 py-1 font-semibold ${
                          logoScale === sz
                            ? 'border-[#6C22A6] bg-[#6C22A6] text-white dark:border-[#B779FF] dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                            : 'border-[#E2DDD2] bg-[#FAF8F3] text-[#17161B] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]'
                        }`}
                      >
                        {sz}px
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="font-bold text-[#17161B] dark:text-[#F3F4F6]">المتغيّر اللوني</div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['full', 'ألوان كاملة (نهاري)'],
                        ['full-dark', 'ألوان كاملة (داكن)'],
                        ['accent-tile', 'أيقونة بنفسجية'],
                        ['mono-ink', 'أحادي (حبر)'],
                        ['mono-white', 'أحادي (أبيض)'],
                        ['black', 'أسود طباعة A4'],
                      ] as Array<[BrandLogoTone, string]>
                    ).map(([t, lbl]) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setLogoTone(t)}
                        className={`rounded border px-2.5 py-1.5 text-right font-semibold ${
                          logoTone === t
                            ? 'border-[#6C22A6] bg-[#6C22A6]/10 text-[#6C22A6] dark:border-[#B779FF] dark:bg-[#B779FF]/15 dark:text-[#C084FC]'
                            : 'border-[#E2DDD2] bg-[#FAF8F3] text-[#64606E] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* All 5 Logo Compositions + Direct SVG Export */}
          <section>
            <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
              معمارية الشعار — التركيبات الخمس المعتمدة (SVG)
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(
                [
                  {
                    variant: 'horizontal' as BrandLogoVariant,
                    title: 'التركيب الأفقي الأساسي (RTL)',
                    use: 'الشريط الجانبي، رأس الصفحات، والمستندات الرقمية.',
                    size: 38,
                  },
                  {
                    variant: 'vertical' as BrandLogoVariant,
                    title: 'التركيب العمودي المؤسساتي',
                    use: 'شاشة الدخول، الملصقات، وترويسات التقارير السنوية.',
                    size: 52,
                  },
                  {
                    variant: 'app-icon' as BrandLogoVariant,
                    title: 'أيقونة التطبيق والمتصفح (Favicon)',
                    use: 'شريط تبويب المتصفح، PWA، والوضع المطوي للشريط الجانبي.',
                    size: 56,
                  },
                  {
                    variant: 'symbol' as BrandLogoVariant,
                    title: 'الرمز المجرد (Halmos Mark)',
                    use: 'العلامات المائية، الأختام، والشاشات المحدودة المساحة.',
                    size: 56,
                  },
                  {
                    variant: 'monogram' as BrandLogoVariant,
                    title: 'المونوغرام النصي (QED ∎)',
                    use: 'حاشية أوراق الامتحانات الرسمية A4 والمطبوعات أحادية اللون.',
                    size: 36,
                  },
                ]
              ).map((item) => (
                <div
                  key={item.variant}
                  className="flex flex-col justify-between rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]"
                >
                  <div>
                    <div className="flex min-h-[124px] items-center justify-center rounded-md border border-[#EFEAE0] bg-[#FAF8F3] p-4 dark:border-[#1E2436] dark:bg-[#0D1322]">
                      <QEDBrandMark
                        variant={item.variant}
                        tone={item.variant === 'app-icon' ? 'accent-tile' : 'full'}
                        size={item.size}
                      />
                    </div>
                    <h3 className="mt-3 text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                      {item.use}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center gap-2 border-t border-[#EFEAE0] pt-3 dark:border-[#1E2436]">
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadSvg(
                          item.variant,
                          item.variant === 'app-icon' ? 'accent-tile' : 'full'
                        )
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6C22A6] hover:underline dark:text-[#C084FC]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      تنزيل SVG (نهاري)
                    </button>
                    <span className="text-[#E2DDD2] dark:text-[#242C40]">|</span>
                    <button
                      type="button"
                      onClick={() => handleDownloadSvg(item.variant, 'black')}
                      className="text-xs font-semibold text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]"
                    >
                      نسخة طباعة أسود
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Logo Restrictions (Explicit Visual Misuse Plate) */}
          <section>
            <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
              قيود الاستخدام الممنوعة
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  title: 'تشويه النسبة أو المطّ',
                  render: (
                    <div className="scale-x-150 scale-y-75 opacity-80">
                      <QEDSymbolSvg size={44} tone="full" />
                    </div>
                  ),
                },
                {
                  title: 'تدرّجات لونية أو توهّج',
                  render: (
                    <div className="rounded-lg bg-gradient-to-tr from-fuchsia-500 to-cyan-400 p-2 shadow-[0_0_20px_rgba(217,70,239,0.75)]">
                      <QEDSymbolSvg size={40} tone="mono-white" />
                    </div>
                  ),
                },
                {
                  title: 'تدوير الرمز أو إمالته',
                  render: (
                    <div className="rotate-12 opacity-80">
                      <QEDSymbolSvg size={44} tone="full" />
                    </div>
                  ),
                },
                {
                  title: 'تباين ضعيف على خلفية صاخبة',
                  render: (
                    <div className="rounded bg-[#9CA3AF] p-2">
                      <QEDSymbolSvg size={40} tone="full-dark" />
                    </div>
                  ),
                },
              ].map((bad) => (
                <div
                  key={bad.title}
                  className="rounded-lg border border-[#B42318]/30 bg-[#FFFFFF] p-4 dark:border-[#F87171]/30 dark:bg-[#111624]"
                >
                  <div className="relative flex h-24 items-center justify-center overflow-hidden rounded bg-[#FAF8F3] dark:bg-[#0D1322]">
                    {bad.render}
                    <div className="pointer-events-none absolute inset-0 border border-[#B42318]/20" />
                  </div>
                  <div className="mt-2.5 text-xs font-bold text-[#B42318] dark:text-[#F87171]">
                    ✕ ممنوع: {bad.title}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* CHAPTER 3: TYPOGRAPHY & COLOR ARCHITECTURE (PHASES 04–05)         */}
      {/* ================================================================= */}
      {subTab === 'type-color' && (
        <div className="mt-8 space-y-10">
          {/* Interactive Bilingual RTL + LTR Math Specimen */}
          <section className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                اختبار الطباعة ثنائية الاتجاه (العربية RTL + المعادلات LTR)
              </h2>
              <span className="text-xs text-[#64606E] dark:text-[#94A3B8]">
                قاعدة 2+1: IBM Plex Sans Arabic · IBM Plex Mono · Aref Ruqaa (A4 فقط)
              </span>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="block text-xs">
                <span className="font-semibold text-[#64606E] dark:text-[#94A3B8]">النص العربي (RTL)</span>
                <input
                  type="text"
                  value={bidiInputAr}
                  onChange={(e) => setBidiInputAr(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 text-xs text-[#17161B] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
                />
              </label>
              <label className="block text-xs">
                <span className="font-semibold text-[#64606E] dark:text-[#94A3B8]">
                  التعبير الرياضي المعزول (LTR · tabular-nums)
                </span>
                <input
                  type="text"
                  dir="ltr"
                  value={bidiInputMath}
                  onChange={(e) => setBidiInputMath(e.target.value)}
                  className="font-mono-math mt-1 h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 text-xs text-[#17161B] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
                />
              </label>
            </div>

            <div className="mt-4 rounded-md border border-[#EFEAE0] bg-[#FAF8F3] p-4 text-base leading-relaxed text-[#17161B] dark:border-[#1E2436] dark:bg-[#0D1322] dark:text-[#F3F4F6]">
              <span>{bidiInputAr} </span>
              <span className="math-ltr mx-1 rounded bg-[#FFFFFF] px-2 py-0.5 text-sm text-[#6C22A6] dark:bg-[#171D2E] dark:text-[#C084FC]">
                {bidiInputMath}
              </span>
              <span> ثم نطبّق الخاصية العكسية مع تصريح الاستقامية بنفس الترتيب.</span>
            </div>
          </section>

          {/* Full Type Scale Specimen Table */}
          <section>
            <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
              السلّم الطباعي المعتمد ومقاييس القراءة
            </h2>
            <div className="mt-4 divide-y divide-[#E2DDD2] border-y border-[#E2DDD2] dark:divide-[#242C40] dark:border-[#242C40]">
              {QED_TYPE_SCALE.map((t) => (
                <div
                  key={t.id}
                  className="grid items-baseline gap-4 py-4 lg:grid-cols-[260px_1fr]"
                >
                  <div className="text-xs">
                    <div className="font-bold text-[#17161B] dark:text-[#F3F4F6]">{t.labelAr}</div>
                    <div className="font-mono-math mt-1 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                      {t.family} · {t.weight}
                    </div>
                    <div className="font-mono-math mt-0.5 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                      {t.size} / LH {t.lineHeight}
                    </div>
                  </div>
                  <div>
                    <div
                      className={
                        t.id === 'display'
                          ? 'text-2xl font-bold tracking-tight text-[#17161B] sm:text-3xl dark:text-[#F3F4F6]'
                          : t.id === 'h1'
                            ? 'text-xl font-bold text-[#17161B] dark:text-[#F3F4F6]'
                            : t.id === 'h2'
                              ? 'text-lg font-bold text-[#17161B] dark:text-[#F3F4F6]'
                              : t.id === 'h3'
                                ? 'text-[15px] font-semibold text-[#17161B] dark:text-[#F3F4F6]'
                                : t.id === 'meta'
                                  ? 'text-xs font-medium text-[#64606E] dark:text-[#94A3B8]'
                                  : t.id === 'editorial-calligraphy'
                                    ? 'font-calligraphy text-xl font-bold text-[#17161B] dark:text-[#F3F4F6]'
                                    : 'max-w-2xl text-sm leading-relaxed text-[#17161B] dark:text-[#E6E9F0]'
                      }
                    >
                      {t.sampleAr}
                    </div>
                    {t.sampleMath && (
                      <div className="math-ltr mt-1.5 rounded bg-[#EFEAE0]/80 px-2.5 py-1 text-xs text-[#17161B] dark:bg-[#171D2E] dark:text-[#E6E9F0]">
                        {t.sampleMath}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Color Architecture 60-30-10 & Token Matrix */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  بنية الألوان والتوكنز الدلالية (توزيع 60–30–10)
                </h2>
                <p className="mt-0.5 text-xs text-[#64606E] dark:text-[#94A3B8]">
                  اضغط على أي لون لنسخ رمز HEX مباشرة. جميع ألوان النص تحقق تباين WCAG AA أو AAA.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] p-1 text-xs dark:border-[#242C40] dark:bg-[#111624]">
                <button
                  type="button"
                  onClick={() => setPaletteTheme('light')}
                  className={`rounded px-3 py-1 font-semibold ${
                    paletteTheme === 'light'
                      ? 'bg-[#17161B] text-white dark:bg-[#F3F4F6] dark:text-[#0A0E1A]'
                      : 'text-[#64606E] dark:text-[#94A3B8]'
                  }`}
                >
                  الوضع النهاري (Archival)
                </button>
                <button
                  type="button"
                  onClick={() => setPaletteTheme('dark')}
                  className={`rounded px-3 py-1 font-semibold ${
                    paletteTheme === 'dark'
                      ? 'bg-[#17161B] text-white dark:bg-[#F3F4F6] dark:text-[#0A0E1A]'
                      : 'text-[#64606E] dark:text-[#94A3B8]'
                  }`}
                >
                  الوضع الداكن (Midnight)
                </button>
              </div>
            </div>

            {/* 60-30-10 Proportion Ribbon */}
            <div className="mt-4 overflow-hidden rounded-md border border-[#E2DDD2] dark:border-[#242C40]">
              <div className="flex h-8 w-full text-[11px] font-bold">
                <div
                  className="flex items-center justify-center"
                  style={{
                    width: '60%',
                    backgroundColor: paletteTheme === 'light' ? '#FAF8F3' : '#0A0E1A',
                    color: paletteTheme === 'light' ? '#17161B' : '#F3F4F6',
                  }}
                >
                  60% خلفية محايدة
                </div>
                <div
                  className="flex items-center justify-center border-x border-[#E2DDD2] dark:border-[#242C40]"
                  style={{
                    width: '30%',
                    backgroundColor: paletteTheme === 'light' ? '#FFFFFF' : '#111624',
                    color: paletteTheme === 'light' ? '#64606E' : '#94A3B8',
                  }}
                >
                  30% أسطح وخطوط
                </div>
                <div
                  className="flex items-center justify-center text-white"
                  style={{
                    width: '10%',
                    backgroundColor: paletteTheme === 'light' ? '#6C22A6' : '#B779FF',
                    color: paletteTheme === 'light' ? '#FFFFFF' : '#0A0E1A',
                  }}
                >
                  10%
                </div>
              </div>
            </div>

            {/* Swatches Grid */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {QED_COLOR_TOKENS.map((tok) => {
                const v = paletteTheme === 'light' ? tok.light : tok.dark;
                const contrast =
                  paletteTheme === 'light' ? tok.contrastLight : tok.contrastDark;
                const isCopied = copiedId === `${tok.id}-${paletteTheme}`;
                return (
                  <button
                    key={tok.id}
                    type="button"
                    onClick={() => handleCopy(`${tok.id}-${paletteTheme}`, v.hex)}
                    className="group flex flex-col justify-between rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-4 text-right transition-colors hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#111624] dark:hover:border-[#B779FF]"
                  >
                    <div>
                      <div className="flex items-center gap-3">
                        <span
                          className="h-11 w-11 shrink-0 rounded-md border border-black/10 dark:border-white/15"
                          style={{ backgroundColor: v.hex }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]">
                              {tok.nameAr}
                            </span>
                            <span className="font-mono-math text-[11px] font-bold text-[#6C22A6] dark:text-[#C084FC]">
                              {isCopied ? 'نُسخ ✓' : v.hex}
                            </span>
                          </div>
                          <div className="font-mono-math mt-0.5 truncate text-[10.5px] text-[#64606E] dark:text-[#94A3B8]">
                            {tok.cssVar} · {contrast}
                          </div>
                        </div>
                      </div>
                      <p className="mt-3 text-[11.5px] leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                        {tok.usage}
                      </p>
                    </div>

                    <div className="font-mono-math mt-3 flex flex-wrap gap-x-3 gap-y-0.5 border-t border-[#EFEAE0] pt-2 text-[10px] text-[#64606E] dark:border-[#1E2436] dark:text-[#94A3B8]">
                      <span>RGB({v.rgb})</span>
                      <span>HSL({v.hsl})</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* CHAPTER 4: GRAPHIC LANGUAGE & UI COMPONENTS (PHASES 06–08)        */}
      {/* ================================================================= */}
      {subTab === 'ui-graphic' && (
        <div className="mt-8 space-y-10">
          {/* Shape Vocabulary & Mathematical Verb Family Forms */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
              <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                مفردات الأشكال ومقياس الانحناءات (Radius)
              </h2>
              <div className="mt-4 space-y-3">
                {QED_RADIUS_SCALE.map((r) => (
                  <div
                    key={r.token}
                    className="flex items-center gap-3 border-b border-[#EFEAE0] pb-3 last:border-b-0 last:pb-0 dark:border-[#1E2436]"
                  >
                    <div
                      className="h-9 w-9 shrink-0 border-2 border-[#6C22A6] bg-[#6C22A6]/8 dark:border-[#B779FF]"
                      style={{ borderRadius: r.px }}
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="font-mono-math font-bold text-[#17161B] dark:text-[#F3F4F6]">
                        {r.token} · {r.px}
                      </div>
                      <div className="mt-0.5 text-[#64606E] dark:text-[#94A3B8]">{r.use}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
              <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                التشفير الهندسي لعائلات الأفعال الرياضية
              </h2>
              <p className="mt-1 text-xs text-[#64606E] dark:text-[#94A3B8]">
                في خرائط تفكيك التمارين، يتطابق شكل العقدة مع طبيعة الفعل الرياضي بحيث يُميَّز حتى
                عند الطباعة بالأبيض والأسود.
              </p>
              <div className="mt-4 space-y-3">
                {(
                  [
                    {
                      fam: 'calc' as ActionFamily,
                      shapeName: 'مستطيل بحواف منضبطة',
                      verbs: 'احسب · أوجد · عيّن · حلّ',
                      sampleVerb: 'احسب',
                    },
                    {
                      fam: 'prove' as ActionFamily,
                      shapeName: 'مثمّن مشطوف الزوايا',
                      verbs: 'بيّن · برهن · استنتج',
                      sampleVerb: 'برهن',
                    },
                    {
                      fam: 'write' as ActionFamily,
                      shapeName: 'صفحة مطوية الركن',
                      verbs: 'اكتب · اجعل',
                      sampleVerb: 'اكتب',
                    },
                  ]
                ).map((item) => {
                  const meta = ACTION_FAMILIES[item.fam];
                  return (
                    <div
                      key={item.fam}
                      className="flex items-center gap-3 rounded-md border border-[#EFEAE0] bg-[#FAF8F3] p-3 dark:border-[#1E2436] dark:bg-[#0D1322]"
                    >
                      <MiniVerbBadgeSvg verb={item.sampleVerb} bg={meta.accent} size={32} />
                      <div className="min-w-0 flex-1 text-xs">
                        <div className="font-bold text-[#17161B] dark:text-[#F3F4F6]">
                          عائلة {meta.label} — {item.shapeName}
                        </div>
                        <div className="mt-0.5 text-[#64606E] dark:text-[#94A3B8]">{item.verbs}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Live Interactive Component Specimen */}
          <section className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-6 dark:border-[#242C40] dark:bg-[#111624]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DDD2] pb-4 dark:border-[#242C40]">
              <div>
                <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  مختبر مكونات واجهة التطبيق (حالات تفاعلية حقيقية)
                </h2>
                <p className="mt-0.5 text-xs text-[#64606E] dark:text-[#94A3B8]">
                  الأزرار، الحقول، التبويبات المقطعية، التنبيهات المزدوجة الترميز، والجداول الجدولية.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSpecimenLoading((l) => !l)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 text-xs font-semibold text-[#17161B] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {specimenLoading ? 'إيقاف حالة التحميل' : 'محاكاة حالة التحميل'}
              </button>
            </div>

            <div className="mt-6 grid gap-8 lg:grid-cols-2">
              {/* Buttons & Segmented Controls */}
              <div className="space-y-5">
                <div>
                  <div className="text-xs font-bold text-[#64606E] dark:text-[#94A3B8]">
                    الأزرار وحالاتها (حشو أفقي 2× الرأسي · انحناء 6px)
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={specimenLoading}
                      className="inline-flex h-9 items-center gap-2 rounded-md bg-[#6C22A6] px-4 text-xs font-bold text-white transition-colors hover:bg-[#531882] disabled:opacity-60 dark:bg-[#B779FF] dark:text-[#0A0E1A] dark:hover:bg-[#CDA0FF]"
                    >
                      {specimenLoading ? 'جارٍ التوليد…' : 'إجراء أساسي'}
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-4 text-xs font-bold text-[#17161B] transition-colors hover:border-[#6C22A6] hover:text-[#6C22A6] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
                    >
                      إجراء ثانوي
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold text-[#64606E] transition-colors hover:bg-[#EFEAE0] hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:bg-[#1E2436]"
                    >
                      إجراء خفيف
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-9 items-center gap-2 rounded-md border border-[#B42318]/40 bg-[#B42318]/8 px-4 text-xs font-bold text-[#B42318] transition-colors hover:bg-[#B42318] hover:text-white dark:border-[#F87171]/40 dark:text-[#F87171]"
                    >
                      تعثّر / حذف
                    </button>
                    <button
                      type="button"
                      disabled
                      className="inline-flex h-9 cursor-not-allowed items-center rounded-md border border-[#E2DDD2] bg-[#F3F0E8] px-4 text-xs font-semibold text-[#64606E] opacity-55 dark:border-[#242C40] dark:bg-[#171D2E]"
                    >
                      معطّل
                    </button>
                  </div>
                </div>

                {/* Segmented Filter + Switch */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#EFEAE0] pt-4 dark:border-[#1E2436]">
                  <div className="inline-flex items-center gap-1 rounded-md border border-[#E2DDD2] bg-[#FAF8F3] p-1 dark:border-[#242C40] dark:bg-[#0D1322]">
                    {(
                      [
                        ['all', 'الكل (65)'],
                        ['mastered', 'متقن مستقل'],
                        ['gap', 'فجوة قبلية'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setSpecimenTab(k)}
                        className={`rounded px-3 py-1 text-xs font-semibold transition-colors ${
                          specimenTab === k
                            ? 'bg-[#FFFFFF] text-[#6C22A6] shadow-xs dark:bg-[#171D2E] dark:text-[#C084FC]'
                            : 'text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={specimenSwitch}
                    onClick={() => setSpecimenSwitch((s) => !s)}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[#17161B] dark:text-[#F3F4F6]"
                  >
                    <span
                      className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                        specimenSwitch ? 'bg-[#6C22A6] dark:bg-[#B779FF]' : 'bg-[#D8D2C5] dark:bg-[#2D374E]'
                      }`}
                    >
                      <span
                        className={`h-4 w-4 rounded-full bg-white transition-transform ${
                          specimenSwitch ? '-translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </span>
                    إظهار سلم التنقيط
                  </button>
                </div>

                {/* Semantic Alerts (No hue-only, no thick left bar) */}
                <div className="space-y-2 border-t border-[#EFEAE0] pt-4 text-xs dark:border-[#1E2436]">
                  <div className="flex items-start gap-2 rounded-md border border-[#7C3AED]/30 bg-[#7C3AED]/6 px-3.5 py-2.5 text-[#7C3AED] dark:border-[#C9A0F0]/30 dark:bg-[#7C3AED]/15 dark:text-[#C9A0F0]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      <strong>إتقان مستقل:</strong> أتمّ التلميذ خطوة PGCD دون تلميحات — تُستثنى من
                      مسار المعالجة.
                    </span>
                  </div>
                  <div className="flex items-start gap-2 rounded-md border border-[#B42318]/30 bg-[#B42318]/6 px-3.5 py-2.5 text-[#B42318] dark:border-[#F87171]/30 dark:bg-[#B42318]/15 dark:text-[#F87171]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      <strong>تعثّر متتالي:</strong> فشل S1 يحجب S2 و S3 — يُفعَّل الدخول المعزول
                      للفصل بين الخطأين.
                    </span>
                  </div>
                  <div className="flex items-start gap-2 rounded-md border border-[#1D4ED8]/30 bg-[#1D4ED8]/6 px-3.5 py-2.5 text-[#1D4ED8] dark:border-[#60A5FA]/30 dark:bg-[#1D4ED8]/15 dark:text-[#60A5FA]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      <strong>ملاحظة طباعية:</strong> ورقة الامتحان A4 تبقى بيضاء خالصة حتى في الوضع
                      الداكن.
                    </span>
                  </div>
                </div>
              </div>

              {/* Inputs & Hairline Data Table */}
              <div className="space-y-5">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#64606E] dark:text-[#94A3B8]">
                      حقول الإدخال وحالات التحقق
                    </span>
                    <div className="flex gap-1.5">
                      {(['default', 'success', 'error'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setSpecimenInputState(st)}
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            specimenInputState === st
                              ? 'bg-[#17161B] text-white dark:bg-[#F3F4F6] dark:text-[#0A0E1A]'
                              : 'text-[#64606E] dark:text-[#94A3B8]'
                          }`}
                        >
                          {st === 'default' ? 'افتراضي' : st === 'success' ? 'صالح' : 'خطأ'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    readOnly
                    value={
                      specimenInputState === 'error'
                        ? '4AM-999 (رمز غير مسجّل)'
                        : '4AM-007 · الخاصية العكسية لطالس'
                    }
                    className={`mt-2 h-10 w-full rounded-md border bg-[#FAF8F3] px-3 text-xs text-[#17161B] dark:bg-[#0D1322] dark:text-[#F3F4F6] ${
                      specimenInputState === 'error'
                        ? 'border-[#B42318] dark:border-[#F87171]'
                        : specimenInputState === 'success'
                          ? 'border-[#7C3AED] dark:border-[#C9A0F0]'
                          : 'border-[#E2DDD2] dark:border-[#242C40]'
                    }`}
                  />
                  <div
                    className={`mt-1 text-[11px] ${
                      specimenInputState === 'error'
                        ? 'font-semibold text-[#B42318] dark:text-[#F87171]'
                        : specimenInputState === 'success'
                          ? 'font-semibold text-[#7C3AED] dark:text-[#C9A0F0]'
                          : 'text-[#64606E] dark:text-[#94A3B8]'
                    }`}
                  >
                    {specimenInputState === 'error'
                      ? 'المعرّف غير موجود في شبكة المنهاج الوطني.'
                      : specimenInputState === 'success'
                        ? 'تم التحقق من المهارة وربط متطلباتها القبلية.'
                        : 'أدخل رمز المهارة أو عنوانها للبحث الفوري.'}
                  </div>
                </div>

                {/* Hairline Table with Tabular Numerals */}
                <div className="border-t border-[#EFEAE0] pt-4 dark:border-[#1E2436]">
                  <div className="text-xs font-bold text-[#64606E] dark:text-[#94A3B8]">
                    جدول البيانات الشعري (Tabular Numerals)
                  </div>
                  <table className="mt-2.5 w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E2DDD2] text-[11px] text-[#64606E] dark:border-[#242C40] dark:text-[#94A3B8]">
                        <th className="py-2 text-right font-semibold">الطور</th>
                        <th className="py-2 text-left font-semibold">المهارات</th>
                        <th className="py-2 text-left font-semibold">نسبة الإتقان</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#1E2436]">
                      {[
                        ['الابتدائي (1AP–5AP)', '108', '84.2%'],
                        ['المتوسط (1AM–4AM)', '112', '76.8%'],
                        ['الثانوي (1AS–3AS)', '64', '71.5%'],
                      ].map(([cycle, count, pct]) => (
                        <tr key={cycle}>
                          <td className="py-2 font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                            {cycle}
                          </td>
                          <td className="font-mono-math py-2 text-left text-[#64606E] dark:text-[#94A3B8]">
                            {count}
                          </td>
                          <td className="font-mono-math py-2 text-left font-bold text-[#7C3AED] dark:text-[#C9A0F0]">
                            {pct}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* CHAPTER 5: TOKENS, MOTION, APPLICATIONS & QA AUDIT (PHASES 09–12) */}
      {/* ================================================================= */}
      {subTab === 'tokens-qa' && (
        <div className="mt-8 space-y-10">
          {/* Production Design Tokens Exporter (CSS / JSON) + Spacing Scale */}
          <section className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
            <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                    توكنز التصميم الإنتاجية (CSS / JSON)
                  </h2>
                  <p className="text-xs text-[#64606E] dark:text-[#94A3B8]">
                    متوافقة مباشرة مع Tailwind v4 و React — جاهزة للنسخ أو التنزيل.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTokenFormat('css')}
                    className={`rounded px-2.5 py-1 text-xs font-bold ${
                      tokenFormat === 'css'
                        ? 'bg-[#6C22A6] text-white dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                        : 'text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]'
                    }`}
                  >
                    CSS Variables
                  </button>
                  <button
                    type="button"
                    onClick={() => setTokenFormat('json')}
                    className={`rounded px-2.5 py-1 text-xs font-bold ${
                      tokenFormat === 'json'
                        ? 'bg-[#6C22A6] text-white dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                        : 'text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]'
                    }`}
                  >
                    Design Tokens JSON
                  </button>
                </div>
              </div>

              <pre
                dir="ltr"
                className="font-mono-math mt-3 max-h-[300px] overflow-auto rounded-md border border-[#EFEAE0] bg-[#FAF8F3] p-3.5 text-[11px] leading-relaxed text-[#17161B] dark:border-[#1E2436] dark:bg-[#0A0E1A] dark:text-[#E6E9F0]"
              >
                {tokenFormat === 'css' ? tokensCss : tokensJson}
              </pre>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy('tokens-code', tokenFormat === 'css' ? tokensCss : tokensJson)
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 text-xs font-semibold text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
                >
                  {copiedId === 'tokens-code' ? (
                    <Check className="h-3.5 w-3.5 text-[#7C3AED]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === 'tokens-code' ? 'تم النسخ' : 'نسخ الكود'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      tokenFormat === 'css' ? 'qed-tokens.css' : 'qed-tokens.json',
                      tokenFormat === 'css' ? tokensCss : tokensJson,
                      tokenFormat === 'css' ? 'text/css;charset=utf-8' : 'application/json;charset=utf-8'
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#6C22A6] px-3 text-xs font-bold text-white hover:bg-[#531882] dark:bg-[#B779FF] dark:text-[#0A0E1A]"
                >
                  <Download className="h-3.5 w-3.5" />
                  تنزيل {tokenFormat === 'css' ? 'qed-tokens.css' : 'qed-tokens.json'}
                </button>
              </div>
            </div>

            {/* Swiss 4px Spacing Scale */}
            <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
              <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                سلّم المسافات السويسري (4px Base)
              </h2>
              <div className="mt-4 space-y-2.5">
                {QED_SPACING_SCALE.map((s) => (
                  <div key={s.token} className="text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-math font-bold text-[#17161B] dark:text-[#F3F4F6]">
                        {s.token}
                      </span>
                      <span className="font-mono-math text-[11px] text-[#6C22A6] dark:text-[#C084FC]">
                        {s.px} ({s.rem})
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div
                        className="h-2 shrink-0 rounded-xs bg-[#6C22A6] dark:bg-[#B779FF]"
                        style={{ width: s.px }}
                      />
                      <span className="truncate text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                        {s.use}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Interactive Motion Identity Lab */}
          <section className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DDD2] pb-3.5 dark:border-[#242C40]">
              <div>
                <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  هوية الحركة والتفاعل الوظيفي (Phase 10)
                </h2>
                <p className="text-xs text-[#64606E] dark:text-[#94A3B8]">
                  الحركة تشرح التغيّر المنطقي ولا تزيّن الواجهة · فقط transform و opacity و
                  stroke-dashoffset.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSimulateReducedMotion((r) => !r)}
                  className={`h-8 rounded-md border px-3 text-xs font-semibold ${
                    simulateReducedMotion
                      ? 'border-[#7C3AED] bg-[#7C3AED]/10 text-[#7C3AED] dark:text-[#C9A0F0]'
                      : 'border-[#E2DDD2] bg-[#FAF8F3] text-[#64606E] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]'
                  }`}
                >
                  {simulateReducedMotion ? 'وضع تقليل الحركة: مفعّل' : 'اختبار prefers-reduced-motion'}
                </button>
                <button
                  type="button"
                  onClick={() => setMotionPulseKey((k) => k + 1)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#17161B] px-3 text-xs font-bold text-white dark:bg-[#F3F4F6] dark:text-[#0A0E1A]"
                >
                  <Play className="h-3 w-3" />
                  تشغيل العينة
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {QED_MOTION_TOKENS.map((m) => (
                <div
                  key={`${m.id}-${motionPulseKey}`}
                  className="rounded-md border border-[#EFEAE0] bg-[#FAF8F3] p-3.5 dark:border-[#1E2436] dark:bg-[#0D1322]"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-math font-bold text-[#6C22A6] dark:text-[#C084FC]">
                      {m.duration}
                    </span>
                    <span className="font-mono-math text-[10.5px] text-[#64606E] dark:text-[#94A3B8]">
                      {m.token}
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-[2px] bg-[#E2DDD2] dark:bg-[#1E2436]">
                    <div
                      className="h-full w-full origin-right bg-[#6C22A6] dark:bg-[#B779FF]"
                      style={{
                        transform: motionPulseKey % 2 === 1 ? 'scaleX(0.35)' : 'scaleX(1)',
                        transition: simulateReducedMotion
                          ? 'none'
                          : `transform ${m.duration} ${m.easing}`,
                      }}
                    />
                  </div>
                  <p className="mt-2.5 text-[11px] leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                    {m.purpose}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Brand Applications Showcase (Phase 11) */}
          <section>
            <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
              تطبيقات العلامة الموحّدة (Phase 11)
            </h2>
            <div className="mt-4 grid gap-5 md:grid-cols-2">
              {/* App 1: Official A4 Print Exam Masthead */}
              <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
                <div className="text-xs font-bold text-[#64606E] dark:text-[#94A3B8]">
                  1. ترويسة ورقة الامتحان الرسمية A4 (أبيض دائم للطباعة)
                </div>
                <div className="qed-paper-sheet mt-3 border border-[#17161B] p-4 text-[#111111]">
                  <div className="flex items-center justify-between border-b border-[#17161B] pb-2 text-[10px]">
                    <span>الجمهورية الجزائرية الديمقراطية الشعبية</span>
                    <QEDBrandMark variant="monogram" tone="black" size={20} />
                  </div>
                  <div className="font-calligraphy mt-2 text-center text-base font-bold">
                    اختبار الفصل الأول في مادة الرياضيات — السنة الرابعة متوسط
                  </div>
                  <div className="mt-2 flex justify-between border-t border-[#E2DDD2] pt-1.5 text-[10px] text-[#555555]">
                    <span>المدة: ساعتان</span>
                    <span>التمارين: 4 + وضعية إدماجية</span>
                    <span>النقطة: /20</span>
                  </div>
                </div>
              </div>

              {/* App 2: Editorial Monograph Presentation / Social Card (16:9) */}
              <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
                <div className="text-xs font-bold text-[#64606E] dark:text-[#94A3B8]">
                  2. بطاقة العرض المؤسساتي والتوثيق (16:9 · وضع ليلي)
                </div>
                <div className="mt-3 flex aspect-[16/9] flex-col justify-between rounded-md border border-[#242C40] bg-[#0A0E1A] p-5 text-[#F3F4F6]">
                  <div className="flex items-center justify-between">
                    <QEDBrandMark variant="horizontal" tone="full-dark" size={28} />
                    <span className="font-mono-math text-[10px] text-[#94A3B8]">1AP → 3AS BAC</span>
                  </div>
                  <div>
                    <div className="text-base font-bold leading-snug">
                      314 مهارة وطنية · 374 تمريناً مفكّكاً · تشخيص عادل دون عقاب التتالي
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-[10.5px] text-[#94A3B8]">
                      <span>خريطة المنهاج</span>
                      <span>·</span>
                      <span>تفكيك التمارين</span>
                      <span>·</span>
                      <span>مولّد A4</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Phase 12: Quality Assurance & Brand Audit */}
          <section>
            <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
              تدقيق الجودة والاتساق البصري (Phase 12)
            </h2>
            <div className="mt-4 overflow-x-auto rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] dark:border-[#242C40] dark:bg-[#111624]">
              <table className="w-full min-w-[680px] border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-[#E2DDD2] bg-[#FAF8F3] text-[#64606E] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]">
                    <th className="px-4 py-2.5 font-bold">محور التدقيق</th>
                    <th className="px-3 py-2.5 font-bold">الحالة</th>
                    <th className="px-4 py-2.5 font-bold">دليل التحقق الفعلي في التطبيق</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#1E2436]">
                  {BRAND_QA_AUDIT_ITEMS.map((row) => (
                    <tr key={row.axis}>
                      <td className="px-4 py-2.5 font-bold text-[#17161B] dark:text-[#F3F4F6]">
                        {row.axis}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-[#7C3AED] dark:text-[#C9A0F0]">
                        ✓ {row.status}
                      </td>
                      <td className="px-4 py-2.5 text-[#64606E] dark:text-[#CBD5E1]">
                        {row.detail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* CHAPTER 6: PHASE 13 — ANTI-AI-SLOP DESIGN STANDARD & AUDIT        */}
      {/* ================================================================= */}
      {subTab === 'anti-slop' && (
        <div className="mt-8 space-y-12">
          {/* 1. Core Principle (Asymmetric Editorial Split — Zero Box Clutter) */}
          <section className="grid gap-6 border-b border-[#E2DDD2] pb-8 lg:grid-cols-[240px_1fr] dark:border-[#242C40]">
            <div>
              <div className="font-mono-math text-[11px] font-bold text-[#6C22A6] dark:text-[#C084FC]">
                01 · CORE PRINCIPLE
              </div>
              <h2 className="mt-1 text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                المبدأ الحاكم
              </h2>
            </div>
            <div>
              <p className="max-w-3xl text-base leading-relaxed font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                {PHASE13_ANTI_SLOP_STANDARD.corePrinciple}
              </p>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#64606E] dark:text-[#94A3B8]">
                <span className="font-bold text-[#17161B] dark:text-[#E6E9F0]">الأولويات الثماني:</span>
                {PHASE13_ANTI_SLOP_STANDARD.optimizeFor.map((item, idx) => (
                  <React.Fragment key={item}>
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span>{item}</span>
                  </React.Fragment>
                ))}
              </div>
            </div>
          </section>

          {/* 2. Prohibited Visual Clichés Ledger (Hairline Columns, No Identical Card Clones) */}
          <section>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                02. الكليشيهات البصرية المحظورة وتطبيقها الفعلي في QED
              </h2>
              <span className="text-xs text-[#B42318] dark:text-[#F87171]">
                مرفوضة قطعياً ما لم يوجد مبرر وظيفي قابل للدفاع
              </span>
            </div>

            <div className="mt-4 grid divide-y divide-[#E2DDD2] border-y border-[#E2DDD2] lg:grid-cols-3 lg:divide-x lg:divide-y-0 lg:divide-x-reverse dark:divide-[#242C40] dark:border-[#242C40]">
              {PHASE13_ANTI_SLOP_STANDARD.prohibitedCliches.map((group) => (
                <div key={group.category} className="flex flex-col justify-between py-5 lg:px-5 lg:first:pr-0 lg:last:pl-0">
                  <div>
                    <div className="font-mono-math text-[10.5px] font-semibold text-[#64606E] dark:text-[#94A3B8]">
                      {group.categoryEn}
                    </div>
                    <h3 className="mt-0.5 text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                      {group.category}
                    </h3>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#64606E] dark:text-[#CBD5E1]">
                      {group.items.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <span className="font-mono-math mt-0.5 text-[11px] font-bold text-[#B42318] dark:text-[#F87171]">
                            ✕
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-4 border-t border-[#EFEAE0] pt-3 text-[11.5px] leading-relaxed text-[#7C3AED] dark:border-[#1E2436] dark:text-[#C9A0F0]">
                    <strong>البديل المُنفَّذ في QED: </strong>
                    {group.qedEnforcement}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 3. Five Human Design Principles + Originality Protocol */}
          <section className="grid gap-10 lg:grid-cols-[1.35fr_0.65fr]">
            <div>
              <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                03. مبادئ التوجيه الفني البشري الخمسة
              </h2>
              <dl className="mt-4 divide-y divide-[#E2DDD2] border-y border-[#E2DDD2] text-xs dark:divide-[#242C40] dark:border-[#242C40]">
                {PHASE13_ANTI_SLOP_STANDARD.humanPrinciples.map((p) => (
                  <div key={p.domain} className="grid gap-2 py-4 sm:grid-cols-[175px_1fr] sm:gap-5">
                    <dt className="font-bold text-[#17161B] dark:text-[#F3F4F6]">{p.domain}</dt>
                    <dd className="space-y-1.5">
                      <p className="leading-relaxed text-[#17161B] dark:text-[#E6E9F0]">{p.rule}</p>
                      <p className="leading-relaxed text-[#6C22A6] dark:text-[#C084FC]">
                        <strong>في QED: </strong>
                        {p.qedProof}
                      </p>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                04. منهجية الأصالة (6 مراحل)
              </h2>
              <ol className="mt-4 space-y-3 border-t border-[#E2DDD2] pt-4 text-xs dark:border-[#242C40]">
                {PHASE13_ANTI_SLOP_STANDARD.originalitySteps.map((step, i) => (
                  <li key={step} className="flex items-start gap-3">
                    <span className="font-mono-math mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] border border-[#E2DDD2] text-[10.5px] font-bold text-[#6C22A6] dark:border-[#242C40] dark:text-[#C084FC]">
                      0{i + 1}
                    </span>
                    <span className="leading-relaxed text-[#17161B] dark:text-[#E6E9F0]">{step}</span>
                  </li>
                ))}
              </ol>

              {/* Section 6: No Shortcuts Rule */}
              <div className="mt-6 border-t-2 border-[#17161B] pt-4 dark:border-[#334155]">
                <div className="text-xs font-bold text-[#B42318] dark:text-[#F87171]">
                  06. قاعدة منع الاختصارات (No Shortcuts)
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#64606E] dark:text-[#CBD5E1]">
                  {PHASE13_ANTI_SLOP_STANDARD.noShortcutsWarning}
                </p>
              </div>
            </div>
          </section>

          {/* 5. Interactive 10-Question Art Director Rejection Test */}
          <section className="border-t-2 border-[#17161B] pt-6 dark:border-[#334155]">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="font-mono-math text-[11px] font-bold text-[#6C22A6] dark:text-[#C084FC]">
                  05 · DESIGN REVIEW — REJECTION TEST
                </div>
                <h2 className="mt-1 text-lg font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  اختبار الرفض التصميمي التفاعلي (10 أسئلة حاسمة)
                </h2>
                <p className="mt-1 text-xs text-[#64606E] dark:text-[#94A3B8]">
                  اختر أي وحدة فعلية في QED وافحصها سؤالاً بسؤال؛ أي إجابة تكشف نمطية أو زخرفة مجانية تستوجب الرفض وإعادة التصميم فوراً.
                </p>
              </div>

              {/* Live Verdict Summary */}
              <div className="flex items-center gap-4 text-xs">
                <div className="text-left">
                  <div className="text-[11px] text-[#64606E] dark:text-[#94A3B8]">نتيجة الاختبار</div>
                  <div
                    className={`font-mono-math text-lg font-bold ${
                      rejectionScore.passed === rejectionScore.total
                        ? 'text-[#7C3AED] dark:text-[#C9A0F0]'
                        : 'text-[#B42318] dark:text-[#F87171]'
                    }`}
                  >
                    {rejectionScore.passed} / {rejectionScore.total}{' '}
                    <span className="font-sans text-xs">
                      {rejectionScore.passed === rejectionScore.total
                        ? '— مُجاز بصرياً'
                        : '— يتطلب إعادة تصميم'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const reset: Record<string, boolean> = {};
                    for (const q of PHASE13_ANTI_SLOP_STANDARD.rejectionQuestions) {
                      reset[q.id] = !q.failIfYes;
                    }
                    setRejectionAnswers(reset);
                  }}
                  className="h-8 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
                >
                  إعادة ضبط المراجعة
                </button>
              </div>
            </div>

            {/* Screen Selector Tabs */}
            <div className="mt-4 flex flex-wrap items-center gap-1.5 border-b border-[#E2DDD2] pb-4 dark:border-[#242C40]">
              {PHASE13_ANTI_SLOP_STANDARD.rejectionScreens.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setAuditScreenId(sc.id)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    auditScreenId === sc.id
                      ? 'border-[#17161B] bg-[#17161B] text-white dark:border-[#B779FF] dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                      : 'border-[#E2DDD2] bg-[#FFFFFF] text-[#64606E] hover:border-[#6C22A6] hover:text-[#17161B] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            {/* 10 Questions Ledger */}
            <div className="divide-y divide-[#E2DDD2] border-b border-[#E2DDD2] dark:divide-[#242C40] dark:border-[#242C40]">
              {PHASE13_ANTI_SLOP_STANDARD.rejectionQuestions.map((q, idx) => {
                const ans = rejectionAnswers[q.id];
                const isPassing = q.failIfYes ? ans === false : ans === true;
                const rationale = q.qedRationaleByScreen[auditScreenId] ?? '';

                return (
                  <div
                    key={q.id}
                    className="grid items-start gap-3 py-4 md:grid-cols-[1fr_160px]"
                  >
                    <div>
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono-math text-xs font-bold text-[#64606E] dark:text-[#94A3B8]">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <h3 className="text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                          {q.questionAr}
                        </h3>
                      </div>
                      <p className="mt-1 pr-6 text-xs leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                        {rationale}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRejectionAnswers((prev) => ({ ...prev, [q.id]: true }))}
                        className={`h-7 rounded border px-2.5 text-xs font-bold transition-colors ${
                          ans === true
                            ? q.failIfYes
                              ? 'border-[#B42318] bg-[#B42318] text-white'
                              : 'border-[#7C3AED] bg-[#7C3AED] text-white'
                            : 'border-[#E2DDD2] bg-[#FFFFFF] text-[#64606E] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]'
                        }`}
                      >
                        نعم
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectionAnswers((prev) => ({ ...prev, [q.id]: false }))}
                        className={`h-7 rounded border px-2.5 text-xs font-bold transition-colors ${
                          ans === false
                            ? q.failIfYes
                              ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                              : 'border-[#B42318] bg-[#B42318] text-white'
                            : 'border-[#E2DDD2] bg-[#FFFFFF] text-[#64606E] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]'
                        }`}
                      >
                        لا
                      </button>
                      <span
                        className={`font-mono-math w-11 text-left text-[11px] font-bold ${
                          isPassing
                            ? 'text-[#7C3AED] dark:text-[#C9A0F0]'
                            : 'text-[#B42318] dark:text-[#F87171]'
                        }`}
                      >
                        {isPassing ? 'مقبول' : 'رفض'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 7. Final Acceptance Criteria (9 Points) */}
          <section>
            <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
              07. معايير القبول النهائي التسعة
            </h2>
            <ol className="mt-4 grid gap-x-8 gap-y-3 border-t border-[#E2DDD2] pt-4 text-xs sm:grid-cols-2 lg:grid-cols-3 dark:border-[#242C40]">
              {PHASE13_ANTI_SLOP_STANDARD.acceptanceCriteria.map((item, i) => (
                <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="font-mono-math font-bold text-[#7C3AED] dark:text-[#C9A0F0]">
                    0{i + 1}
                  </span>
                  <span className="text-[#17161B] dark:text-[#E6E9F0]">{item}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
};
