import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckSquare,
  ClipboardCheck,
  Compass,
  Contrast,
  FileText,
  Filter,
  GitBranch,
  GraduationCap,
  HardDrive,
  Home,
  KeyRound,
  Layers,
  Map,
  Menu,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Play,
  RotateCcw,
  Route,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { BrandSubTab } from './BrandSystemView';

export type StudioTab =
  | 'workflow'
  | 'universe'
  | 'path'
  | 'student-diagnostic'
  | 'textbook-4am'
  | 'textbook-1as'
  | 'textbook-2as'
  | 'textbook-access'
  | 'exam'
  | 'decomposition'
  | 'diagnostics'
  | 'drive'
  | 'qa'
  | 'brand';
export type UniverseMode = 'explore' | 'teacher' | 'parent' | 'tour';
export type DecompositionSubTab = '4am' | 'primary';
export type DiagnosticsSubTab = 'qcm' | 'poster' | 'audit' | 'remediation' | 'stepmap';

interface AppSidebarProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  universeMode: UniverseMode;
  onSelectUniverseMode: (mode: UniverseMode) => void;
  decompositionSubTab: DecompositionSubTab;
  onSelectDecompositionSubTab: (sub: DecompositionSubTab) => void;
  diagnosticsSubTab: DiagnosticsSubTab;
  onSelectDiagnosticsSubTab: (sub: DiagnosticsSubTab) => void;
  brandSubTab: BrandSubTab;
  onSelectBrandSubTab: (sub: BrandSubTab) => void;
  onDispatchCanvasCommand?: (
    cmd: 'search' | 'diagnostic' | 'explore_halmos' | 'mastery' | 'filter' | 'labels' | 'import' | 'reset'
  ) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenLanding?: () => void;
  onOpenStudentPortal?: () => void;
}

const UNIVERSE_SUBS: Array<{
  id: UniverseMode;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'explore', label: 'استكشاف الخريطة', icon: Compass },
  { id: 'teacher', label: 'الأستاذ (القسم)', icon: Users },
  { id: 'parent', label: 'تقرير الولي', icon: GraduationCap },
  { id: 'tour', label: 'عرض تلقائي', icon: Play },
];

const DECOMPOSITION_SUBS: Array<{ id: DecompositionSubTab; label: string }> = [
  { id: '4am', label: 'محلّل K–12 (374 تمريناً)' },
  { id: 'primary', label: 'الطور الابتدائي (1AP–5AP)' },
];

const DIAGNOSTICS_SUBS: Array<{ id: DiagnosticsSubTab; label: string }> = [
  { id: 'qcm', label: 'QCM تشخيصي (1AM–4AM)' },
  { id: 'poster', label: 'اللوحة المعمارية (v3)' },
  { id: 'audit', label: 'تحكيم الابتدائي (1AP–5AP)' },
  { id: 'remediation', label: 'دليل المعالجة (10 عوائق)' },
  { id: 'stepmap', label: 'خريطة الخطوات العمودية' },
];

const BRAND_SUBS: Array<{ id: BrandSubTab; label: string }> = [
  { id: 'strategy', label: '01–02 الاستراتيجية والفن' },
  { id: 'logo', label: '03 نظام الشعار (SVG)' },
  { id: 'type-color', label: '04–05 الطباعة والألوان' },
  { id: 'ui-graphic', label: '06–08 اللغة والمكونات' },
  { id: 'tokens-qa', label: '09–12 التوكنز والتدقيق' },
  { id: 'anti-slop', label: '13 النزاهة واختبار الرفض' },
];

const MAIN_NAV: Array<{
  id: StudioTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'workflow', label: 'متابعة المسار والجودة', icon: Activity },
  { id: 'universe', label: 'الخريطة الوطنية', icon: Map },
  { id: 'path', label: 'المسار التعلّمي', icon: Route },
  { id: 'student-diagnostic', label: 'اختبار التلميذ التشخيصي', icon: GraduationCap },
  { id: 'textbook-4am', label: 'كتاب 4AM الرقمي', icon: BookOpen },
  { id: 'textbook-1as', label: 'كتاب 1AS الرقمي', icon: BookOpen },
  { id: 'textbook-2as', label: 'كتاب 2AS الرقمي', icon: BookOpen },
  { id: 'textbook-access', label: 'صلاحيات الكتب (4AM/1AS/2AS)', icon: KeyRound },
  { id: 'decomposition', label: 'تفكيك التمارين', icon: GitBranch },
  { id: 'exam', label: 'مولّد الامتحانات', icon: FileText },
  { id: 'diagnostics', label: 'التشخيص والتحكيم', icon: ClipboardCheck },
  { id: 'drive', label: 'Google Drive', icon: HardDrive },
  { id: 'qa', label: 'المراجعة والاعتماد', icon: CheckSquare },
  { id: 'brand', label: 'الهوية والنظام البصري', icon: Palette },
];

const CANVAS_TOOLS: Array<{
  cmd: 'diagnostic' | 'explore_halmos' | 'mastery' | 'filter' | 'labels' | 'import' | 'reset';
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { cmd: 'diagnostic', label: 'التشخيص والعلاج (الدرج)', icon: ClipboardCheck },
  { cmd: 'explore_halmos', label: 'استكشاف هالموس التلقائي', icon: Compass },
  { cmd: 'mastery', label: 'تراكب الإتقان التشخيصي', icon: Activity },
  { cmd: 'filter', label: 'تصفية الطور والميدان', icon: Filter },
  { cmd: 'labels', label: 'إظهار أسماء المهارات', icon: Layers },
  { cmd: 'import', label: 'استيراد ملف إتقان JSON', icon: Upload },
  { cmd: 'reset', label: 'إعادة توسيط الخريطة', icon: RotateCcw },
];

export const AppSidebar: React.FC<AppSidebarProps> = ({
  activeTab,
  onSelectTab,
  universeMode,
  onSelectUniverseMode,
  decompositionSubTab,
  onSelectDecompositionSubTab,
  diagnosticsSubTab,
  onSelectDiagnosticsSubTab,
  brandSubTab,
  onSelectBrandSubTab,
  onDispatchCanvasCommand,
  darkMode,
  onToggleDark,
  collapsed,
  onToggleCollapse,
  onOpenLanding,
  onOpenStudentPortal,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderNavBody = (isCollapsed: boolean, closeMobile?: () => void) => (
    <div className="flex h-full flex-col">
      {/* Top Rail Header: Expand/Collapse + Brand Mark */}
      <div
        className={`flex h-12 shrink-0 items-center border-b border-[#E2DDD2] dark:border-[#242C40] ${
          isCollapsed ? 'justify-center px-1' : 'justify-between px-3'
        }`}
      >
        {!isCollapsed && (
          <button
            type="button"
            onClick={() => {
              onSelectTab('universe');
              onSelectUniverseMode('explore');
              closeMobile?.();
            }}
            className="flex items-center gap-2 overflow-hidden text-right"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  dir="ltr"
                  className="inline-flex items-center gap-1.5 font-mono text-[14px] font-bold tracking-[0.2em] text-[#1B1B1A] dark:text-[#F1EFEA]"
                >
                  <span>QED</span>
                  <span
                    className="inline-block h-[0.72em] w-[0.72em] rounded-[1px] bg-[#C83E2B] dark:bg-[#FCA5A5]"
                    aria-hidden="true"
                  />
                </span>
                <span className="text-[10.5px] font-semibold text-[#4C4B47] dark:text-[#9BA5BE]">
                  استوديو
                </span>
              </div>
              <div className="mt-0.5 truncate text-[10px] text-[#75726A] dark:text-[#868B96]">
                المنهاج الجزائري 1AP–3AS
              </div>
            </div>
          </button>
        )}

        {!closeMobile && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] text-[#4C4B47] transition-colors hover:bg-[#EAE6DC] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:bg-[#1E232E] dark:hover:text-[#F1EFEA]"
            title={isCollapsed ? 'توسيع الشريط الجانبي' : 'طيّ إلى شريط الأيقونات'}
            aria-label={isCollapsed ? 'توسيع الشريط الجانبي' : 'طيّ إلى شريط الأيقونات'}
          >
            {isCollapsed ? (
              <PanelRightOpen className="h-4 w-4" />
            ) : (
              <PanelRightClose className="h-4 w-4" />
            )}
          </button>
        )}

        {closeMobile && (
          <button
            type="button"
            onClick={closeMobile}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] text-[#4C4B47] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]"
            aria-label="إغلاق القائمة"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Scrollable Rail Clusters */}
      <nav
        aria-label="التنقل الرئيسي"
        className={`flex-1 overflow-y-auto py-2.5 ${isCollapsed ? 'px-1.5' : 'px-2'}`}
      >
        {/* Quick Search Trigger */}
        <button
          type="button"
          onClick={() => {
            onSelectTab('universe');
            onSelectUniverseMode('explore');
            onDispatchCanvasCommand?.('search');
            closeMobile?.();
          }}
          title="بحث سريع في 314 مهارة (/)"
          className={`mb-1.5 flex w-full items-center gap-2.5 rounded-[3px] py-2 text-xs font-medium text-[#4C4B47] transition-colors hover:bg-[#EAE6DC]/80 hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:bg-[#171B24] dark:hover:text-[#F1EFEA] ${
            isCollapsed ? 'justify-center px-0' : 'px-2.5 text-right'
          }`}
        >
          <Search className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span className="truncate">بحث سريع (/)</span>}
        </button>

        {/* Cluster 1: Primary Studio Modules */}
        <div className="space-y-0.5">
          {MAIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    if (
                      item.id !== 'universe' &&
                      item.id !== 'decomposition' &&
                      item.id !== 'diagnostics' &&
                      item.id !== 'brand'
                    ) {
                      closeMobile?.();
                    }
                  }}
                  title={isCollapsed ? item.label : undefined}
                  className={`group flex w-full items-center gap-2.5 border-r-2 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#25788C] bg-[#EAE6DC] text-[#1B1B1A] dark:border-[#62C3D8] dark:bg-[#1E232E] dark:text-[#F1EFEA]'
                      : 'border-transparent text-[#4C4B47] hover:bg-[#F1EEE6] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:bg-[#171B24] dark:hover:text-[#F1EFEA]'
                  } ${isCollapsed ? 'justify-center px-0' : 'px-2.5 text-right'}`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? 'text-[#25788C] dark:text-[#62C3D8]'
                        : 'text-[#4C4B47] group-hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:group-hover:text-[#F1EFEA]'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </button>

                {/* Expanded Nested Sub-Items for Modules */}
                {!isCollapsed && item.id === 'decomposition' && active && (
                  <div className="mt-1 mr-4 space-y-0.5 border-r border-[#D4D1C7] pr-2.5 dark:border-[#232732]">
                    {DECOMPOSITION_SUBS.map((sub) => {
                      const subActive = decompositionSubTab === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            onSelectDecompositionSubTab(sub.id);
                            closeMobile?.();
                          }}
                          className={`flex w-full items-center gap-2 px-2 py-1.5 text-right text-[11.5px] transition-colors ${
                            subActive
                              ? 'font-bold text-[#25788C] dark:text-[#62C3D8]'
                              : 'font-medium text-[#4C4B47] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]'
                          }`}
                        >
                          <span className="truncate">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {!isCollapsed && item.id === 'diagnostics' && active && (
                  <div className="mt-1 mr-4 space-y-0.5 border-r border-[#D4D1C7] pr-2.5 dark:border-[#232732]">
                    {DIAGNOSTICS_SUBS.map((sub) => {
                      const subActive = diagnosticsSubTab === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            onSelectDiagnosticsSubTab(sub.id);
                            closeMobile?.();
                          }}
                          className={`flex w-full items-center gap-2 px-2 py-1.5 text-right text-[11.5px] transition-colors ${
                            subActive
                              ? 'font-bold text-[#25788C] dark:text-[#62C3D8]'
                              : 'font-medium text-[#4C4B47] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]'
                          }`}
                        >
                          <span className="truncate">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {!isCollapsed && item.id === 'brand' && active && (
                  <div className="mt-1 mr-4 space-y-0.5 border-r border-[#D4D1C7] pr-2.5 dark:border-[#232732]">
                    {BRAND_SUBS.map((sub) => {
                      const subActive = brandSubTab === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            onSelectBrandSubTab(sub.id);
                            closeMobile?.();
                          }}
                          className={`flex w-full items-center gap-2 px-2 py-1.5 text-right text-[11.5px] transition-colors ${
                            subActive
                              ? 'font-bold text-[#25788C] dark:text-[#62C3D8]'
                              : 'font-medium text-[#4C4B47] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]'
                          }`}
                        >
                          <span className="truncate">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Cluster 2: Universe Perspective Modes */}
        {activeTab === 'universe' && (
          <div className="mt-3 space-y-1 border-t border-[#D4D1C7] pt-3 dark:border-[#232732]">
            {UNIVERSE_SUBS.map((sub) => {
              const SubIcon = sub.icon;
              const subActive = universeMode === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    onSelectUniverseMode(sub.id);
                    closeMobile?.();
                  }}
                  title={isCollapsed ? sub.label : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-[3px] py-2 text-xs font-semibold transition-colors ${
                    subActive
                      ? 'bg-[#25788C] text-white dark:bg-[#62C3D8] dark:text-[#11172A]'
                      : 'border border-transparent text-[#4C4B47] hover:bg-[#EAE6DC]/70 hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:bg-[#171B24] dark:hover:text-[#F1EFEA]'
                  } ${isCollapsed ? 'justify-center px-0' : 'px-2.5 text-right'}`}
                >
                  <SubIcon className="h-4 w-4 shrink-0" />
                  {!isCollapsed && <span className="truncate">{sub.label}</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* Cluster 3: Universe Interactive Canvas Tools */}
        {activeTab === 'universe' && (universeMode === 'explore' || universeMode === 'tour') && (
          <div className="mt-3 space-y-0.5 border-t border-[#D4D1C7] pt-3 dark:border-[#232732]">
            {CANVAS_TOOLS.map((tool) => {
              const ToolIcon = tool.icon;
              return (
                <button
                  key={tool.cmd}
                  type="button"
                  onClick={() => {
                    onDispatchCanvasCommand?.(tool.cmd);
                    closeMobile?.();
                  }}
                  title={isCollapsed ? tool.label : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-[3px] py-2 text-xs font-medium text-[#4C4B47] transition-colors hover:bg-[#EAE6DC]/70 hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:bg-[#171B24] dark:hover:text-[#F1EFEA] ${
                    isCollapsed ? 'justify-center px-0' : 'px-2.5 text-right'
                  }`}
                >
                  <ToolIcon className="h-4 w-4 shrink-0" />
                  {!isCollapsed && <span className="truncate">{tool.label}</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* Quick Compact Sub-Tab Switcher when Collapsed on Multi-View Modules */}
        {isCollapsed && activeTab === 'decomposition' && (
          <div className="mt-3 space-y-1 border-t border-[#D4D1C7] pt-3 dark:border-[#232732]">
            {DECOMPOSITION_SUBS.map((sub, i) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => onSelectDecompositionSubTab(sub.id)}
                title={sub.label}
                className={`font-mono-math flex h-8 w-full items-center justify-center rounded-[3px] text-[10px] font-bold transition-colors ${
                  decompositionSubTab === sub.id
                    ? 'bg-[#25788C] text-white dark:bg-[#62C3D8] dark:text-[#11172A]'
                    : 'text-[#4C4B47] hover:bg-[#EAE6DC] dark:text-[#9BA5BE] dark:hover:bg-[#171B24]'
                }`}
              >
                {i === 0 ? 'K12' : 'AP'}
              </button>
            ))}
          </div>
        )}

        {isCollapsed && activeTab === 'diagnostics' && (
          <div className="mt-3 space-y-1 border-t border-[#D4D1C7] pt-3 dark:border-[#232732]">
            {DIAGNOSTICS_SUBS.map((sub, i) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => onSelectDiagnosticsSubTab(sub.id)}
                title={sub.label}
                className={`font-mono-math flex h-8 w-full items-center justify-center rounded-[3px] text-[10px] font-bold transition-colors ${
                  diagnosticsSubTab === sub.id
                    ? 'bg-[#25788C] text-white dark:bg-[#62C3D8] dark:text-[#11172A]'
                    : 'text-[#4C4B47] hover:bg-[#EAE6DC] dark:text-[#9BA5BE] dark:hover:bg-[#171B24]'
                }`}
              >
                0{i + 1}
              </button>
            ))}
          </div>
        )}

        {isCollapsed && activeTab === 'brand' && (
          <div className="mt-3 space-y-1 border-t border-[#D4D1C7] pt-3 dark:border-[#232732]">
            {BRAND_SUBS.map((sub, i) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => onSelectBrandSubTab(sub.id)}
                title={sub.label}
                className={`font-mono-math flex h-8 w-full items-center justify-center rounded-[3px] text-[10px] font-bold transition-colors ${
                  brandSubTab === sub.id
                    ? 'bg-[#25788C] text-white dark:bg-[#62C3D8] dark:text-[#11172A]'
                    : 'text-[#4C4B47] hover:bg-[#EAE6DC] dark:text-[#9BA5BE] dark:hover:bg-[#171B24]'
                }`}
              >
                0{i + 1}
              </button>
            ))}
          </div>
        )}
      </nav>

      {/* Bottom Footer: Portal Controls + Contrast Theme Switch */}
      <div className="shrink-0 space-y-1 border-t border-[#D4D1C7] p-2 dark:border-[#232732]">
        {onOpenStudentPortal && (
          <button
            type="button"
            onClick={() => {
              onOpenStudentPortal();
              closeMobile?.();
            }}
            title="فتح بوابة التلميذ المعزولة"
            className={`flex h-8 w-full items-center gap-2 rounded-[3px] text-xs font-semibold text-[#25788C] transition-colors hover:bg-[#EAE6DC] dark:text-[#62C3D8] dark:hover:bg-[#1E232E] ${
              isCollapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
          >
            <GraduationCap className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span className="truncate">بوابة التلميذ المعزولة</span>}
          </button>
        )}
        {onOpenLanding && (
          <button
            type="button"
            onClick={() => {
              onOpenLanding();
              closeMobile?.();
            }}
            title="الخروج إلى الصفحة الرئيسية"
            className={`flex h-8 w-full items-center gap-2 rounded-[3px] text-xs font-medium text-[#4C4B47] transition-colors hover:bg-[#EAE6DC] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:bg-[#1E232E] dark:hover:text-[#F1EFEA] ${
              isCollapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
          >
            <Home className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span className="truncate">الصفحة الرئيسية</span>}
          </button>
        )}
        <button
          type="button"
          onClick={onToggleDark}
          title={darkMode ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الداكن'}
          className={`flex h-9 w-full items-center gap-2 rounded-[3px] text-xs font-medium text-[#1B1B1A] transition-colors hover:bg-[#EAE6DC] dark:text-[#F1EFEA] dark:hover:bg-[#1E232E] ${
            isCollapsed ? 'justify-center px-0' : 'px-2.5'
          }`}
        >
          <Contrast className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span>{darkMode ? 'الوضع النهاري' : 'الوضع الداكن'}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Compact Header Bar (< lg) */}
      <header className="no-print sticky top-0 z-30 flex h-11 items-center justify-between border-b border-[#D4D1C7] bg-[#FAF9F5] px-4 lg:hidden dark:border-[#232732] dark:bg-[#12151C]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#B8B4A8] bg-white text-[#1B1B1A] dark:border-[#334155] dark:bg-[#11172A] dark:text-[#F1EFEA]"
            aria-label="فتح القائمة"
          >
            <Menu className="h-4 w-4" />
          </button>
          <span
            dir="ltr"
            className="inline-flex items-center gap-1.5 font-mono text-[14px] font-bold tracking-[0.2em] text-[#1B1B1A] dark:text-[#F1EFEA]"
          >
            <span>QED</span>
            <span
              className="inline-block h-[0.72em] w-[0.72em] rounded-[1px] bg-[#C83E2B] dark:bg-[#FCA5A5]"
              aria-hidden="true"
            />
          </span>
          <span className="text-xs font-semibold text-[#4C4B47] dark:text-[#9BA5BE]">
            {MAIN_NAV.find((n) => n.id === activeTab)?.label}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleDark}
          className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#B8B4A8] bg-white text-[#1B1B1A] dark:border-[#334155] dark:bg-[#11172A] dark:text-[#F1EFEA]"
          aria-label="تبديل المظهر"
        >
          <Contrast className="h-4 w-4" />
        </button>
      </header>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex bg-[#1B1B1A]/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-full w-64 border-l border-[#D4D1C7] bg-[#FAF9F5] dark:border-[#232732] dark:bg-[#12151C]"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNavBody(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Desktop Archival Right-Edge Studio Sidebar (52px collapsed, 232px expanded) */}
      <aside
        className={`no-print sticky top-0 hidden h-screen shrink-0 border-l border-[#D4D1C7] bg-[#FAF9F5] transition-[width] duration-200 lg:block dark:border-[#232732] dark:bg-[#12151C] ${
          collapsed ? 'w-[52px]' : 'w-[232px]'
        }`}
      >
        {renderNavBody(collapsed)}
      </aside>
    </>
  );
};
