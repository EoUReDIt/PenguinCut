import { CalendarDays, Captions, Eye, EyeOff, Loader2, MapPin, Maximize2, Minimize2, Sparkles, Type } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { PortraitFitMode, VideoOrientation, VideoOverlayOptions } from '../../types/video.ts';
import { setStoredPortraitFitMode } from '../../services/introOutroStorage.ts';
import { useI18n } from '../../i18n/index.tsx';
import { Tooltip } from '../ui/Tooltip.tsx';

// components/studio-v2/PreviewDisplayToggles.tsx
// 미리보기 아래에 붙는 표시 on/off 스위치 및 AI 제목·자막 원클릭 생성 버튼.
// 설정 모달까지 들어가지 않고도 제목·날짜·위치·자막을 바로 끄고 켤 수 있다.
// 스위치는 실제 내보내기 옵션(overlayOptions)을 직접 바꾸므로 미리보기와 결과물이 항상 같다.

type DisplayKey = 'showTitle' | 'showDate' | 'showLocation' | 'showSubtitle';

interface DisplayToggleItem {
  key: DisplayKey;
  label: string;
  Icon: LucideIcon;
  on: boolean;
}

interface PreviewDisplayTogglesProps {
  overlayOptions: VideoOverlayOptions;
  orientation?: VideoOrientation;
  onUpdateOverlay: (patch: Partial<VideoOverlayOptions>) => void;
  hasSegments?: boolean;
  isBusy?: boolean;
  isGeneratingTitle?: boolean;
  isGeneratingCaptions?: boolean;
  onRegenerateTitle?: () => void;
  onRegenerateCaptions?: () => void;
}

const PORTRAIT_FIT_OPTIONS: Array<{
  mode: PortraitFitMode;
  labelKey: string;
  tipKey: string;
  Icon: LucideIcon;
}> = [
  {
    mode: 'blur-fit',
    labelKey: '흐림 맞춤',
    tipKey: '9:16 화면에 원본 영상 전체를 잘림 없이 중앙 배치하고 배경을 흐리게 채워요.',
    Icon: Minimize2,
  },
  {
    mode: 'contain',
    labelKey: '전체 맞춤',
    tipKey: '9:16 화면에 원본 영상 전체를 잘림 없이 검정 여백과 함께 맞춰요.',
    Icon: Minimize2,
  },
  {
    mode: 'cover',
    labelKey: '꽉 채우기',
    tipKey: '9:16 화면을 여백 없이 꽉 채우도록 확대해요 (좌우가 잘릴 수 있어요).',
    Icon: Maximize2,
  },
];

export const PreviewDisplayToggles = ({
  overlayOptions,
  orientation = 'landscape',
  onUpdateOverlay,
  hasSegments = false,
  isBusy = false,
  isGeneratingTitle = false,
  isGeneratingCaptions = false,
  onRegenerateTitle,
  onRegenerateCaptions,
}: PreviewDisplayTogglesProps) => {
  const { ui } = useI18n();
  const activePortraitFitMode: PortraitFitMode = overlayOptions.portraitFitMode ?? 'blur-fit';

  const items: DisplayToggleItem[] = [
    {
      key: 'showTitle',
      label: ui('제목'),
      Icon: Type,
      on: overlayOptions.showTitle !== false,
    },
    {
      key: 'showDate',
      label: ui('날짜'),
      Icon: CalendarDays,
      on: overlayOptions.showDate !== false,
    },
    {
      key: 'showLocation',
      label: ui('위치'),
      Icon: MapPin,
      on: overlayOptions.showLocation !== false,
    },
    {
      key: 'showSubtitle',
      label: ui('자막'),
      Icon: Captions,
      on: overlayOptions.showSubtitle !== false,
    },
  ];
  const allOn = items.every((item) => item.on);
  const masterLabel = allOn ? ui('모두 끄기') : ui('모두 켜기');
  const canGenerate = hasSegments && !isBusy;

  return (
    <div className="sv2-display-bar" role="group" aria-label={ui('화면 표시 스위치')}>
      <span className="sv2-display-bar-label">{ui('표시')}</span>
      <div className="sv2-display-bar-chips">
        {items.map(({ key, label, Icon, on }) => {
          const action = on ? ui('끄기') : ui('켜기');
          const actionLabel = ui('{label} {action}', { label, action });
          return (
            <Tooltip key={key} content={actionLabel}>
              <button
                type="button"
                className="sv2-display-chip"
                data-on={on}
                aria-pressed={on}
                aria-label={actionLabel}
                onClick={() => onUpdateOverlay({ [key]: !on })}
              >
                <Icon size={13} strokeWidth={2} aria-hidden="true" />
                <span>{label}</span>
                <span className="sv2-display-chip-dot" aria-hidden="true" />
              </button>
            </Tooltip>
          );
        })}
      </div>
      {orientation === 'portrait' && (
        <div className="sv2-display-ai-group" role="group" aria-label={ui('9:16 영상 맞춤')}>
          <span className="sv2-display-bar-label">{ui('9:16 맞춤')}</span>
          {PORTRAIT_FIT_OPTIONS.map(({ mode, labelKey, tipKey, Icon }) => {
            const active = activePortraitFitMode === mode;
            const label = ui(labelKey);
            return (
              <Tooltip key={mode} content={ui(tipKey)}>
                <button
                  type="button"
                  className="sv2-display-chip"
                  data-on={active}
                  aria-pressed={active}
                  aria-label={label}
                  onClick={() => {
                    setStoredPortraitFitMode(mode);
                    onUpdateOverlay({ portraitFitMode: mode });
                  }}
                >
                  <Icon size={12} strokeWidth={2} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              </Tooltip>
            );
          })}
        </div>
      )}
      {(onRegenerateTitle || onRegenerateCaptions) && (
        <div className="sv2-display-ai-group" role="group" aria-label={ui('AI 제목·자막 생성')}>
          {onRegenerateTitle && (
            <Tooltip
              content={
                canGenerate
                  ? ui('영상 장면에 맞는 고유한 제목을 AI로 새로 만들어요.')
                  : ui('AI 자동 편집으로 하이라이트를 만든 뒤 사용할 수 있어요.')
              }
            >
              <span className="sv2-export-guard">
                <button
                  type="button"
                  className="sv2-display-ai-btn"
                  disabled={!canGenerate || isGeneratingTitle}
                  onClick={onRegenerateTitle}
                >
                  {isGeneratingTitle ? (
                    <Loader2 size={12} className="sv2-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles size={12} aria-hidden="true" />
                  )}
                  <span>{isGeneratingTitle ? ui('제목 생성 중…') : ui('AI 제목')}</span>
                </button>
              </span>
            </Tooltip>
          )}
          {onRegenerateCaptions && (
            <Tooltip
              content={
                canGenerate
                  ? ui('하이라이트 컷에 맞춰 AI 자막을 새로 생성해요.')
                  : ui('AI 자동 편집으로 하이라이트를 만든 뒤 사용할 수 있어요.')
              }
            >
              <span className="sv2-export-guard">
                <button
                  type="button"
                  className="sv2-display-ai-btn"
                  disabled={!canGenerate || isGeneratingCaptions}
                  onClick={onRegenerateCaptions}
                >
                  {isGeneratingCaptions ? (
                    <Loader2 size={12} className="sv2-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles size={12} aria-hidden="true" />
                  )}
                  <span>{isGeneratingCaptions ? ui('자막 생성 중…') : ui('AI 자막')}</span>
                </button>
              </span>
            </Tooltip>
          )}
        </div>
      )}
      <Tooltip content={masterLabel}>
        <button
          type="button"
          className="sv2-display-master"
          aria-label={masterLabel}
          onClick={() => {
            const next = !allOn;
            onUpdateOverlay({
              showTitle: next,
              showDate: next,
              showLocation: next,
              showSubtitle: next,
            });
          }}
        >
          {allOn ? (
            <EyeOff size={13} strokeWidth={2} aria-hidden="true" />
          ) : (
            <Eye size={13} strokeWidth={2} aria-hidden="true" />
          )}
          <span>{masterLabel}</span>
        </button>
      </Tooltip>
    </div>
  );
};
