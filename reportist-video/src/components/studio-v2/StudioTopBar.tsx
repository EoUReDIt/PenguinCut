import {
  ChevronDown,
  CircleHelp,
  Download,
  Globe,
  Info,
  PanelLeftClose,
  PanelLeftOpen,
  RectangleHorizontal,
  RectangleVertical,
  Settings,
} from 'lucide-react';
import { PenguinLogo } from '../common/PenguinLogo.tsx';
import { ThemeToggleButton } from '../common/ThemeToggleButton.tsx';
import { Tooltip } from '../ui/Tooltip.tsx';
import { getLandingPath, getLanguageCode, useI18n } from '../../i18n/index.tsx';
import type { VideoOrientation } from '../../types/video.ts';
import type { ExportBlockReason } from './types.ts';

// components/studio-v2/StudioTopBar.tsx — 좌측 도크 토글/언어/설정/내보내기.
// AI 모델 선택은 설정 모달(StudioV2SettingsModal)로 이관했다.

interface StudioTopBarProps {
  projectName: string;
  onOpenLanguageModal: () => void;
  /** 온보딩 가이드를 처음부터 다시 보여준다. */
  onReplayGuide: () => void;
  onOpenSettings: () => void;
  isDockOpen: boolean;
  onToggleDock: () => void;
  onExport: () => void;
  canExport: boolean;
  isExporting: boolean;
  exportBlockReason?: ExportBlockReason;
  orientation: VideoOrientation;
  onOrientationChange: (o: VideoOrientation) => void;
}

export const StudioTopBar = ({
  projectName,
  onOpenLanguageModal,
  onReplayGuide,
  onOpenSettings,
  isDockOpen,
  onToggleDock,
  onExport,
  canExport,
  isExporting,
  exportBlockReason = null,
  orientation,
  onOrientationChange,
}: StudioTopBarProps) => {
  const { locale, currentLocaleInfo, ui, t } = useI18n();
  const languageCode = getLanguageCode(locale);

  const resolvedBlockReason: ExportBlockReason =
    exportBlockReason ?? (isExporting ? 'exporting' : !canExport ? 'needs-analysis' : null);
  const isExportDisabled = !canExport || isExporting;

  const exportBlockDetails: { hint: string; detail: string } | null = (() => {
    if (!isExportDisabled || !resolvedBlockReason) return null;
    switch (resolvedBlockReason) {
      case 'no-videos':
        return {
          hint: ui('영상을 먼저 추가하세요'),
          detail: ui('영상을 추가하고 AI 자동 편집을 실행하면 MP4 내보내기가 활성화돼요.'),
        };
      case 'needs-analysis':
        return {
          hint: ui('AI 편집 후 내보내기 가능'),
          detail: ui('AI 자동 편집으로 하이라이트 장면을 먼저 골라야 MP4로 내보낼 수 있어요.'),
        };
      case 'analyzing':
        return {
          hint: ui('AI 분석 중…'),
          detail: ui('AI 하이라이트 분석이 끝나면 MP4 내보내기가 자동으로 열려요.'),
        };
      case 'removing-clip':
        return {
          hint: ui('타임라인 정리 중…'),
          detail: ui('삭제한 영상의 컷을 정리하는 중이에요. 잠시 후 내보낼 수 있어요.'),
        };
      case 'exporting':
        return {
          hint: ui('내보내는 중…'),
          detail: ui('현재 MP4 영상을 렌더링하고 있어요.'),
        };
      default:
        return null;
    }
  })();

  return (
    <header className="sv2-topbar">
      <Tooltip content={isDockOpen ? ui('영상 목록 닫기') : ui('영상 목록 열기')}>
        <button
          type="button"
          className="sv2-btn sv2-btn-icon sv2-btn-ghost"
          onClick={onToggleDock}
          aria-expanded={isDockOpen}
          aria-label={isDockOpen ? ui('영상 목록 닫기') : ui('영상 목록 열기')}
        >
          {isDockOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
        </button>
      </Tooltip>
      <Tooltip content="PenguinCut">
        <a
          className="sv2-brand"
          href={getLandingPath(locale)}
          aria-label="PenguinCut"
        >
          <PenguinLogo size={26} className="sv2-brand-logo" />
          <span className="sv2-brand-text">PenguinCut</span>
        </a>
      </Tooltip>
      {projectName && <span className="sv2-project-name">{projectName}</span>}

      <div className="sv2-topbar-spacer" />

      <Tooltip content={ui('화면 비율')}>
        <div className="sv2-segmented">
          <Tooltip content={ui('가로 영상 (16:9)')}>
            <button
              type="button"
              data-active={orientation === 'landscape'}
              aria-pressed={orientation === 'landscape'}
              aria-label={ui('가로 영상 (16:9)')}
              onClick={() => onOrientationChange('landscape')}
            >
              <RectangleHorizontal size={17} strokeWidth={2} />
            </button>
          </Tooltip>
          <Tooltip content={ui('세로 영상 (9:16)')}>
            <button
              type="button"
              data-active={orientation === 'portrait'}
              aria-pressed={orientation === 'portrait'}
              aria-label={ui('세로 영상 (9:16)')}
              onClick={() => onOrientationChange('portrait')}
            >
              <RectangleVertical size={17} strokeWidth={2} />
            </button>
          </Tooltip>
        </div>
      </Tooltip>

      <Tooltip content={`${languageCode} · ${currentLocaleInfo.nativeName}`}>
        <button
          type="button"
          className="sv2-model-trigger sv2-lang-trigger"
          onClick={onOpenLanguageModal}
          aria-label={`${languageCode} · ${currentLocaleInfo.nativeName}`}
        >
          <Globe size={14} />
          <span className="sv2-lang-code">{languageCode}</span>
          <ChevronDown size={13} className="sv2-model-chevron" />
        </button>
      </Tooltip>

      {/* 테마·가이드·설정은 하나의 아이콘 버튼 그룹으로 묶는다. */}
      <div className="sv2-btn-group" role="group" aria-label={ui('화면 도구')}>
        <ThemeToggleButton />

        <Tooltip content={ui('사용 가이드 다시 보기')}>
          <button
            type="button"
            className="sv2-btn sv2-btn-icon sv2-settings-trigger"
            onClick={onReplayGuide}
            aria-label={ui('사용 가이드 다시 보기')}
          >
            <CircleHelp size={18} />
          </button>
        </Tooltip>

        <Tooltip content={t('common.settings')}>
          <button
            type="button"
            className="sv2-btn sv2-btn-icon sv2-settings-trigger"
            onClick={onOpenSettings}
            aria-haspopup="dialog"
            aria-label={t('common.settings')}
          >
            <Settings size={18} />
          </button>
        </Tooltip>
      </div>

      <div className="sv2-export-wrap">
        {exportBlockDetails && !isExporting && (
          <Tooltip content={exportBlockDetails.detail}>
            <span
              className="sv2-export-block-hint"
              role="status"
              aria-live="polite"
              tabIndex={0}
            >
              <Info size={13} aria-hidden="true" />
              <span>{exportBlockDetails.hint}</span>
            </span>
          </Tooltip>
        )}
        <Tooltip
          content={exportBlockDetails ? exportBlockDetails.detail : ui('완성된 하이라이트를 MP4로 저장해요.')}
        >
          <span
            className="sv2-export-guard"
            tabIndex={isExportDisabled ? 0 : undefined}
            aria-label={exportBlockDetails ? exportBlockDetails.detail : undefined}
          >
            <button
              type="button"
              className="sv2-btn sv2-btn-primary"
              onClick={onExport}
              disabled={isExportDisabled}
              data-tour="onboarding-export"
              data-tour-ready={canExport && !isExporting ? 'true' : 'false'}
            >
              <Download size={16} /> {isExporting ? ui('내보내는 중…') : ui('MP4 내보내기')}
            </button>
          </span>
        </Tooltip>
      </div>
    </header>
  );
};
