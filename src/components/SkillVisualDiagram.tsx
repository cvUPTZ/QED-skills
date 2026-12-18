import React, { useMemo, useState } from 'react';
import { SkillNode } from '../lib/curriculum';
import {
  VisualAct,
  buildLearningPathSvg,
  buildMeaningSvg,
  buildMisconceptionSvg,
  buildVisualActCaption,
} from '../lib/skillVisuals';

interface SkillVisualDiagramProps {
  skill: SkillNode;
  initialAct?: VisualAct;
  compact?: boolean;
  hideTabs?: boolean;
}

const ACT_TABS: Array<{ id: VisualAct; label: string }> = [
  { id: 'meaning', label: '1 · المعنى' },
  { id: 'misconception', label: '2 · الخطأ الشائع' },
  { id: 'path', label: '3 · المسار' },
];

export const SkillVisualDiagram: React.FC<SkillVisualDiagramProps> = ({
  skill,
  initialAct = 'meaning',
  compact = false,
  hideTabs = false,
}) => {
  const [act, setAct] = useState<VisualAct>(initialAct);

  // If hideTabs is true, always follow initialAct directly
  const activeAct = hideTabs ? initialAct : act;

  const svgMarkup = useMemo(() => {
    if (activeAct === 'meaning') return buildMeaningSvg(skill);
    if (activeAct === 'misconception') return buildMisconceptionSvg(skill);
    return buildLearningPathSvg(skill);
  }, [skill, activeAct]);

  const caption = useMemo(() => buildVisualActCaption(skill, activeAct), [skill, activeAct]);

  return (
    <div className="border-t border-b border-[#E2DDD2] py-3 dark:border-[#242C40]">
      {!hideTabs && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[#64606E] dark:text-[#94A3B8]">
            الشرح البصري التفاعلي
          </span>
          <div className="flex items-center gap-1.5">
            {ACT_TABS.map((t) => {
              const on = activeAct === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAct(t.id)}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    on
                      ? 'bg-[#6C22A6] text-white dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                      : 'border border-[#E2DDD2] text-[#64606E] hover:border-[#6C22A6] hover:text-[#17161B] dark:border-[#242C40] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div
        key={`${skill.id}-${activeAct}`}
        className={`qed-vis-stage mx-auto ${compact ? 'max-w-[420px]' : 'w-full'}`}
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />

      <p
        className={`mt-2 text-center text-xs leading-relaxed ${
          caption.isError
            ? 'font-medium text-[#B42318] dark:text-[#F87171]'
            : 'text-[#64606E] dark:text-[#94A3B8]'
        }`}
      >
        {caption.text}
      </p>
    </div>
  );
};
