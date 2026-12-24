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
import { QEDSymbolSvg } from './QEDBrandMark';
import { BrandSubTab } from './BrandSystemView';

export type StudioTab =
  | 'universe'
  | 'path'
  | 'student-diagnostic'
  | 'textbook-4am'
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
  { id: 'universe', label: 'الخريطة الوطنية', icon: Map },
  { id: 'path', label: 'المسار التعلّمي', icon: Route },
  { id: 'student-diagnostic', label: 'اختبار التلميذ التشخيصي', icon: GraduationCap },
  { id: 'textbook-4am', label: 'كتاب 4AM الرقمي', icon: BookOpen },
  { id: 'textbook-access', label: 'صلاحيات كتاب 4AM', icon: KeyRound },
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
            <QEDSymbolSvg size={26} tone="accent-tile" className="shrink-0" />
            <div className="min-w-0">
              <div className="truncate text-xs font-bold leading-tight text-[#17161B] dark:text-[#F3F4F6]">
                استوديو QED
              </div>
              <div className="truncate text-[10px] text-[#64606E] dark:text-[#94A3B8]">
                المنهاج الجزائري 1AP–3AS
              </div>
            </div>
          </button>
        )}

        {!closeMobile && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64606E] transition-colors hover:bg-[#EFEAE0] hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:bg-[#1E2436] dark:hover:text-[#F3F4F6]"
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
            className="inline-flex h-8 w-8 items-center justify-center rounded text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]"
            aria-label="إغلاق القائمة"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Scrollable Rail Clusters */}
      <nav
        aria-label="التنقل الرئيسي"
        className={`flex-1 overflow-y-auto py-2.5 ${isCollapsed ? 'px-1.5' : 'px-2.5'}`}
      >
        {/* Quick Search Trigger (top of cluster, just like the Atlas studio rail) */}
        <button
          type="button"
          onClick={() => {
            onSelectTab('universe');
            onSelectUniverseMode('explore');
            onDispatchCanvasCommand?.('search');
            closeMobile?.();
          }}
          title="بحث سريع في 314 مهارة (/)"
          className={`mb-1.5 flex w-full items-center gap-2.5 rounded-md py-2 text-xs font-medium text-[#64606E] transition-colors hover:bg-[#EFEAE0]/80 hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:bg-[#171D2E] dark:hover:text-[#F3F4F6] ${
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
                  className={`group flex w-full items-center gap-2.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#EFEAE0] text-[#17161B] dark:bg-[#1E2436] dark:text-[#F3F4F6]'
                      : 'text-[#64606E] hover:bg-[#EFEAE0]/60 hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:bg-[#171D2E] dark:hover:text-[#F3F4F6]'
                  } ${isCollapsed ? 'justify-center px-0' : 'px-2.5 text-right'}`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? 'text-[#6C22A6] dark:text-[#C084FC]'
                        : 'text-[#64606E] group-hover:text-[#17161B] dark:text-[#94A3B8] dark:group-hover:text-[#F3F4F6]'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </button>

                {/* Expanded Nested Sub-Items for Modules */}
                {!isCollapsed && item.id === 'decomposition' && active && (
                  <div className="mt-1 mr-4 space-y-0.5 border-r border-[#E2DDD2] pr-2.5 dark:border-[#242C40]">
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
                          className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-right text-[11.5px] transition-colors ${
                            subActive
                              ? 'font-bold text-[#6C22A6] dark:text-[#C084FC]'
                              : 'font-medium text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]'
                          }`}
                        >
                          <span className="truncate">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {!isCollapsed && item.id === 'diagnostics' && active && (
                  <div className="mt-1 mr-4 space-y-0.5 border-r border-[#E2DDD2] pr-2.5 dark:border-[#242C40]">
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
                          className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-right text-[11.5px] transition-colors ${
                            subActive
                              ? 'font-bold text-[#6C22A6] dark:text-[#C084FC]'
                              : 'font-medium text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]'
                          }`}
                        >
                          <span className="truncate">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {!isCollapsed && item.id === 'brand' && active && (
                  <div className="mt-1 mr-4 space-y-0.5 border-r border-[#E2DDD2] pr-2.5 dark:border-[#242C40]">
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
                          className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-right text-[11.5px] transition-colors ${
                            subActive
                              ? 'font-bold text-[#6C22A6] dark:text-[#C084FC]'
                              : 'font-medium text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]'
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

        {/* Cluster 2: Universe Perspective Modes (always reachable in collapsed OR expanded rail when on Universe!) */}
        {activeTab === 'universe' && (
          <div className="mt-3 space-y-1 border-t border-[#E2DDD2] pt-3 dark:border-[#242C40]">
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
                  className={`flex w-full items-center gap-2.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                    subActive
                      ? 'bg-[#17161B] text-white dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                      : 'border border-transparent text-[#64606E] hover:bg-[#EFEAE0]/70 hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:bg-[#171D2E] dark:hover:text-[#F3F4F6]'
                  } ${isCollapsed ? 'justify-center px-0' : 'px-2.5 text-right'}`}
                >
                  <SubIcon className="h-4 w-4 shrink-0" />
                  {!isCollapsed && <span className="truncate">{sub.label}</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* Cluster 3: Universe Interactive Canvas Tools (Pulse, Filter, Layers, Import, Reset) */}
        {activeTab === 'universe' && (universeMode === 'explore' || universeMode === 'tour') && (
          <div className="mt-3 space-y-0.5 border-t border-[#E2DDD2] pt-3 dark:border-[#242C40]">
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
                  className={`flex w-full items-center gap-2.5 rounded-md py-2 text-xs font-medium text-[#64606E] transition-colors hover:bg-[#EFEAE0]/70 hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:bg-[#171D2E] dark:hover:text-[#F3F4F6] ${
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
          <div className="mt-3 space-y-1 border-t border-[#E2DDD2] pt-3 dark:border-[#242C40]">
            {DECOMPOSITION_SUBS.map((sub, i) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => onSelectDecompositionSubTab(sub.id)}
                title={sub.label}
                className={`font-mono-math flex h-8 w-full items-center justify-center rounded-md text-[10px] font-bold transition-colors ${
                  decompositionSubTab === sub.id
                    ? 'bg-[#17161B] text-white dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                    : 'text-[#64606E] hover:bg-[#EFEAE0] dark:text-[#94A3B8] dark:hover:bg-[#171D2E]'
                }`}
              >
                {i === 0 ? 'K12' : 'AP'}
              </button>
            ))}
          </div>
        )}

        {isCollapsed && activeTab === 'diagnostics' && (
          <div className="mt-3 space-y-1 border-t border-[#E2DDD2] pt-3 dark:border-[#242C40]">
            {DIAGNOSTICS_SUBS.map((sub, i) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => onSelectDiagnosticsSubTab(sub.id)}
                title={sub.label}
                className={`font-mono-math flex h-8 w-full items-center justify-center rounded-md text-[10px] font-bold transition-colors ${
                  diagnosticsSubTab === sub.id
                    ? 'bg-[#17161B] text-white dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                    : 'text-[#64606E] hover:bg-[#EFEAE0] dark:text-[#94A3B8] dark:hover:bg-[#171D2E]'
                }`}
              >
                0{i + 1}
              </button>
            ))}
          </div>
        )}

        {isCollapsed && activeTab === 'brand' && (
          <div className="mt-3 space-y-1 border-t border-[#E2DDD2] pt-3 dark:border-[#242C40]">
            {BRAND_SUBS.map((sub, i) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => onSelectBrandSubTab(sub.id)}
                title={sub.label}
                className={`font-mono-math flex h-8 w-full items-center justify-center rounded-md text-[10px] font-bold transition-colors ${
                  brandSubTab === sub.id
                    ? 'bg-[#17161B] text-white dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                    : 'text-[#64606E] hover:bg-[#EFEAE0] dark:text-[#94A3B8] dark:hover:bg-[#171D2E]'
                }`}
              >
                0{i + 1}
              </button>
            ))}
          </div>
        )}
      </nav>

      {/* Bottom Footer: Portal Controls + Contrast Theme Switch */}
      <div className="shrink-0 space-y-1 border-t border-[#E2DDD2] p-2 dark:border-[#242C40]">
        {onOpenStudentPortal && (
          <button
            type="button"
            onClick={() => {
              onOpenStudentPortal();
              closeMobile?.();
            }}
            title="فتح بوابة التلميذ المعزولة"
            className={`flex h-8 w-full items-center gap-2 rounded-md text-xs font-semibold text-[#6C22A6] transition-colors hover:bg-[#EFEAE0] dark:text-[#C084FC] dark:hover:bg-[#1E2436] ${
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
            className={`flex h-8 w-full items-center gap-2 rounded-md text-xs font-medium text-[#64606E] transition-colors hover:bg-[#EFEAE0] hover:text-[#17161B] dark:text-[#94A3B8] dark:hover:bg-[#1E2436] dark:hover:text-[#F3F4F6] ${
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
          className={`flex h-9 w-full items-center gap-2 rounded-md text-xs font-medium text-[#17161B] transition-colors hover:bg-[#EFEAE0] dark:text-[#E6E9F0] dark:hover:bg-[#1E2436] ${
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
      <header className="no-print sticky top-0 z-30 flex h-13 items-center justify-between border-b border-[#E2DDD2] bg-[#FDFBF7] px-4 lg:hidden dark:border-[#242C40] dark:bg-[#080C18]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E2DDD2] bg-[#FFFFFF] text-[#17161B] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
            aria-label="فتح القائمة"
          >
            <Menu className="h-4 w-4" />
          </button>
          <QEDSymbolSvg size={24} tone="accent-tile" className="shrink-0" />
          <span className="text-xs font-semibold text-[#17161B] dark:text-[#F3F4F6]">
            {MAIN_NAV.find((n) => n.id === activeTab)?.label}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleDark}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E2DDD2] bg-[#FFFFFF] text-[#17161B] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
          aria-label="تبديل المظهر"
        >
          <Contrast className="h-4 w-4" />
        </button>
      </header>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex bg-[#17161B]/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-full w-64 border-l border-[#E2DDD2] bg-[#FFFFFF] dark:border-[#242C40] dark:bg-[#111624]"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNavBody(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Desktop Ultra-Slim Sticky Right-Edge Studio Icon Rail (52px collapsed by default, 232px expanded) */}
      <aside
        className={`no-print sticky top-0 hidden h-screen shrink-0 border-l border-[#E2DDD2] bg-[#FFFFFF] transition-[width] duration-200 lg:block dark:border-[#242C40] dark:bg-[#0D1322] ${
          collapsed ? 'w-[52px]' : 'w-[232px]'
        }`}
      >
        {renderNavBody(collapsed)}
      </aside>
    </>
  );
};
