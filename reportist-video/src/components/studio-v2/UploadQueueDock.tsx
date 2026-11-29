import { useRef } from 'react';
import { MessageSquareText, Music2, Plus, Scissors, Sparkles, Upload, UploadCloud, X } from 'lucide-react';
import type {
  MusicBeatSummary,
  ProcessingProgress,
  VideoItem,
  VideoTaskProgress,
} from '../../types/video.ts';
import type { VideoSortMode } from './types.ts';
import type { VideoShareItem } from '../../types/share.ts';
import { useI18n } from '../../i18n/index.tsx';
import { formatAnalysisEta } from '../../services/analysisEta.ts';
import { ShimmeringText } from '../common/ShimmeringText.tsx';
import { SharedVideosPanel } from '../community/SharedVideosPanel.tsx';
import { PageTransition } from './PageTransition.tsx';
import { VideoContextMenu } from './VideoContextMenu.tsx';
import { formatShootDate } from './types.ts';
import { Tooltip } from '../ui/Tooltip.tsx';
import { StarBorder } from '../common/StarBorder.tsx';

// components/studio-v2/UploadQueueDock.tsx
// 분석 전/중 좌측 원본 리스트. 썸네일 + 촬영일만 최소 표시하고,
// 분석이 끝나면 카드가 빠지고 전체 도크가 부드럽게 사라진다.
// 분석 중에는 progress.videoTasks(영상별 독립 슬롯)를 읽어 카드마다
// 다른 단계/진행률을 보여준다.
// 상단 탭으로 원본 영상 목록과 공유 영상 패널(내 영상 등록 + 다른 사람 영상 감상)을 전환한다.

export type LeftDockTab = 'source' | 'share';

interface UploadQueueDockProps {
  videos: VideoItem[];
  isProcessing: boolean;
  isPreparingVideos?: boolean;
  collapsed: boolean;
  landedVideos?: Set<string>;
  videoTasks?: VideoTaskProgress[];
  /** 전체 AI 분석 진행률 및 예상 남은 시간 */
  analysisProgress?: ProcessingProgress | null;
  /** 원본 삭제 연출 중인 영상 id. 카드의 삭제 버튼을 잠근다. */
  removingVideoIds?: Set<string>;
  /** 현재 좌측 독 탭. CenterStudioView가 자동 접힘 규칙과 함께 관리한다. */
  activeTab: LeftDockTab;
  onTabChange: (tab: LeftDockTab) => void;
  /** 공유 탭에서 고른 영상. 중앙 미리보기에서 바로 재생한다. */
  selectedSharedVideo: VideoShareItem | null;
  onSelectSharedVideo: (video: VideoShareItem | null) => void;
  onFilesSelected: (files: File[]) => void;
  onAddVideos: () => void;
  onRemoveVideo: (id: string) => void;
  /** 우클릭 메뉴의 위쪽/아래쪽 삭제용 일괄 삭제. */
  onRemoveVideos?: (ids: string[]) => void;
  onSortVideos?: (mode: VideoSortMode) => void;
  onStartAnalysis: () => void;
  onCancel: () => void;
  /** 온보딩 중에만 번들 샘플을 프로젝트에 넣는다. */
  onLoadSampleVideos?: () => Promise<unknown>;
  isLoadingSample?: boolean;
  /** 가이드 진행 중일 때만 샘플 버튼을 노출한다. */
  isOnboardingActive?: boolean;
  /** 클리핑 가이드 프롬프트 토글 (기본 false) */
  promptEnabled: boolean;
  onTogglePromptEnabled: (enabled: boolean) => void;
  clippingPrompt: string;
  onChangeClippingPrompt: (value: string) => void;
  /** 음악 비트·에너지 피크 보조 클리핑 토글 (기본 false) */
  musicAssistEnabled: boolean;
  onToggleMusicAssistEnabled: (enabled: boolean) => void;
  musicAssistFile: File | null;
  onPickMusicAssistFile: (file: File) => void;
  onClearMusicAssistFile: () => void;
  /** 현재 스튜디오 BGM으로 이미 올라온 오디오 파일이 있을 때 원클릭 연결용 */
  studioBgmFile?: File | null;
  musicBeatSummary?: MusicBeatSummary | null;
  isDecodingMusic?: boolean;
  musicDecodeError?: boolean;
  /** 프롬프트나 음악 보조 설정이 마지막 분석 이후 변경되어 재분석이 가능할 때 true */
  hasGuidanceChanges?: boolean;
}

type UiFn = (source: string, params?: Record<string, string | number>) => string;

function taskBadge(task: VideoTaskProgress | undefined, hasSegments: boolean, ui: UiFn) {
  if (!task) {
    if (hasSegments) return { label: ui('컷 완료'), done: true, active: false, pct: 100, queued: false };
    return { label: ui('대기 중'), done: false, active: false, pct: 0, queued: false };
  }
  const pct = Math.max(0, Math.min(100, Math.floor(task.progressPercent)));
  switch (task.stage) {
    case 'extract-waiting':
      return {
        label: ui('추출 대기 중'),
        done: false,
        active: true,
        pct,
        queued: true,
      };
    case 'extracting':
      return {
        label: ui('프레임 추출 {pct}%', { pct }),
        done: false,
        active: true,
        pct,
        queued: false,
      };
    case 'queued': {
      const pos = Math.max(0, task.queuePosition ?? 0);
      return {
        label: ui('대기열 {pos}번', { pos }),
        done: false,
        active: true,
        pct,
        queued: true,
      };
    }
    case 'analyzing':
      return {
        label: ui('AI 분석 중 {pct}%', { pct }),
        done: false,
        active: true,
        pct,
        queued: false,
      };
    case 'done':
    case 'reused':
      return { label: ui('컷 완료'), done: true, active: false, pct: 100, queued: false };
    default:
      return { label: ui('대기 중'), done: false, active: false, pct: 0, queued: false };
  }
}

export const UploadQueueDock = ({
  videos,
  isProcessing,
  isPreparingVideos,
  collapsed,
  landedVideos,
  videoTasks,
  analysisProgress,
  removingVideoIds,
  activeTab,
  onTabChange,
  selectedSharedVideo,
  onSelectSharedVideo,
  onFilesSelected,
  onAddVideos,
  onRemoveVideo,
  onRemoveVideos,
  onSortVideos,
  onStartAnalysis,
  onCancel,
  onLoadSampleVideos,
  isLoadingSample,
  isOnboardingActive,
  promptEnabled,
  onTogglePromptEnabled,
  clippingPrompt,
  onChangeClippingPrompt,
  musicAssistEnabled,
  onToggleMusicAssistEnabled,
  musicAssistFile,
  onPickMusicAssistFile,
  onClearMusicAssistFile,
  studioBgmFile,
  musicBeatSummary,
  isDecodingMusic,
  musicDecodeError,
  hasGuidanceChanges,
}: UploadQueueDockProps) => {
  const { ui } = useI18n();
  const musicInputRef = useRef<HTMLInputElement>(null);

  // 분석 중에 새 영상을 넣으면 분석 시작 시점의 스냅샷이 다시 덮어써서 방금 넣은 영상이 사라진다.
  // 자막 다듬기(분석)가 끝날 때까지 추가 경로를 전부 잠근다.
  const addDisabled = isProcessing || activeTab !== 'source';
  const addHint = isProcessing
    ? ui('분석이 끝나면 영상을 추가할 수 있어요')
    : ui('영상 추가');
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (addDisabled) return;
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('video/'));
    if (files.length) onFilesSelected(files);
  };

  const hasPending = videos.some((v) => (v.segments?.length ?? 0) === 0);
  const canRunAnalysis = videos.length > 0 && !isPreparingVideos && (hasPending || Boolean(hasGuidanceChanges));
  const isRerunMode = !hasPending && Boolean(hasGuidanceChanges);
  const taskByVideoId = buildTaskMap(videoTasks);
  const doneCount = videoTasks
    ? videoTasks.filter((t) => t.stage === 'done' || t.stage === 'reused').length
    : videos.filter((v) => (v.segments?.length ?? 0) > 0).length;

  return (
    <div
      className="sv2-dock"
      data-collapsed={collapsed}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <div className="sv2-dock-inner">
        <div className="sv2-dock-tabs" role="tablist" aria-label={ui('좌측 패널')}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'source'}
            className="sv2-dock-tab"
            onClick={() => onTabChange('source')}
          >
            <span>{ui('원본 영상')}</span>
            <span className="sv2-dock-tab-count">
              {isProcessing && videoTasks ? `${doneCount}/${videos.length}` : videos.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'share'}
            className="sv2-dock-tab"
            onClick={() => onTabChange('share')}
          >
            <span>{ui('공유')}</span>
          </button>
        </div>

        {/* 탭이 바뀌면 Animate UI PageTransition으로 패널 내용을 전환한다. 탭 바 자체는 고정. */}
        <PageTransition effect="slide" pageKey={activeTab} className="sv2-dock-page">
          {activeTab === 'source' ? (
            <>
              <div className="sv2-dock-add-row">
                <Tooltip content={addHint}>
                  <button
                    type="button"
                    className="sv2-dock-add"
                    onClick={onAddVideos}
                    disabled={addDisabled}
                    aria-label={addHint}
                  >
                    <Plus size={15} />
                    <span>{ui('영상 추가')}</span>
                  </button>
                </Tooltip>
              </div>

              <div className="sv2-dock-list">
                {videos.length === 0 && (
                  <button
                    type="button"
                    className="sv2-dock-empty"
                    onClick={onAddVideos}
                    disabled={addDisabled}
                  >
                    <UploadCloud size={30} />
                    <span>
                      {ui('영상을 끌어다 놓거나')}
                      <br />
                      {ui('여기서 영상을 추가해 주세요')}
                    </span>
                  </button>
                )}

                {videos.map((video, index) => {
                  const segment = video.segments?.[0];
                  const segmentCount = video.segments?.length ?? 0;
                  const task = taskByVideoId.get(video.id);
                  const badge = taskBadge(task, segmentCount > 0, ui);
                  const done = segmentCount > 0 || badge.done;
                  const label =
                    done &&
                    segmentCount > 0 &&
                    (task?.stage === 'done' || task?.stage === 'reused' || !task)
                      ? ui('컷 {count}개 완료', { count: segmentCount })
                      : badge.label;
                  const shootDate = formatShootDate(segment) || video.metadataDate || '';
                  const isRemoving = removingVideoIds?.has(video.id) ?? false;
                  return (
                    <VideoContextMenu
                      key={video.id}
                      disabled={isProcessing || isRemoving}
                      hasAbove={index > 0}
                      hasBelow={index < videos.length - 1}
                      onDelete={() => onRemoveVideo(video.id)}
                      onDeleteAbove={() => {
                        const ids = videos.slice(0, index).map((v) => v.id);
                        if (onRemoveVideos) onRemoveVideos(ids);
                        else ids.forEach((id) => onRemoveVideo(id));
                      }}
                      onDeleteBelow={() => {
                        const ids = videos.slice(index + 1).map((v) => v.id);
                        if (onRemoveVideos) onRemoveVideos(ids);
                        else ids.forEach((id) => onRemoveVideo(id));
                      }}
                      onSort={(mode) => onSortVideos?.(mode)}
                    >
                      <div
                        className="sv2-upload-card"
                        data-cut-card-id={video.id}
                        data-active={badge.active}
                        data-done={done}
                        // 분석 중에만 착지한 카드를 접는다. 분석이 끝나면 삭제할 수 있도록 다시 노출한다.
                        data-landed={isProcessing && (landedVideos?.has(video.id) ?? false)}
                        data-removing={isRemoving}
                      >
                      {video.thumbnailUrl ? (
                        <img className="sv2-upload-thumb" src={video.thumbnailUrl} alt="" />
                      ) : (
                        <div className="sv2-upload-thumb" />
                      )}
                      <div className="sv2-upload-meta">
                        <Tooltip content={video.name}>
                          <div className="sv2-upload-name">
                            {badge.active ? (
                              <ShimmeringText
                                text={video.name}
                                duration={1.4}
                                className="sv2-shimmer-name"
                              />
                            ) : (
                              video.name
                            )}
                          </div>
                        </Tooltip>
                        <div className="sv2-upload-date">{shootDate}</div>
                      </div>
                      {!isProcessing && (
                        <div className="sv2-upload-side">
                          <button
                            type="button"
                            className="sv2-upload-card-remove"
                            onClick={() => onRemoveVideo(video.id)}
                            disabled={isRemoving}
                            aria-label={ui('영상 삭제')}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      )}
                      {/* 진행률은 카드 하단에 꽉 붙은 얇은 선으로만 표시한다. 상태 문구는 aria로만 제공. */}
                      {isProcessing && !done && (
                        <div
                          className="sv2-progress-bar sv2-card-progress"
                          data-queued={badge.queued}
                          role="progressbar"
                          aria-label={label}
                          aria-valuenow={badge.pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className="sv2-progress-fill"
                            style={{ width: `${badge.pct}%` }}
                          />
                        </div>
                      )}
                      {/* 분석 중인 카드에만 React Bits Star Border를 얹어 어떤 영상이 진행 중인지 바로 알 수 있게 한다.
                          데모 기본값(Comet)과 같은 파라미터를 쓰고, 카드 라운드(9px)만 유지한다.
                          다크 테마에서는 studioV2.css에서 별을 반전해 흰 빛으로 보이게 한다. */}
                      {isProcessing && badge.active && (
                        <StarBorder
                          as="div"
                          className="sv2-upload-star-border"
                          theme="light"
                          color="#18181b"
                          trailColor="#18181b"
                          duration={4}
                          thickness={1}
                          radius={9}
                          trailLength={0.3}
                          stars={1}
                          glow={0.6}
                          sparkle={false}
                          hover="none"
                          clickPulse={false}
                          backgroundColor="transparent"
                          borderColor="transparent"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'block',
                            width: '100%',
                            height: '100%',
                            padding: 0,
                            background: 'transparent',
                            borderRadius: 'inherit',
                            pointerEvents: 'none',
                            zIndex: 4,
                          }}
                        />
                      )}
                      </div>
                    </VideoContextMenu>
                  );
                })}
              </div>

              <div className="sv2-dock-footer">
                {!isProcessing && (
                  <div className="sv2-dock-guidance">
                    <div className="sv2-guidance-group">
                      <div className="sv2-guidance-row">
                        <span className="sv2-guidance-title">
                          <MessageSquareText size={13} aria-hidden="true" />
                          <span>{ui('클리핑 프롬프트')}</span>
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={promptEnabled}
                          aria-label={ui('클리핑 프롬프트 사용')}
                          className="sv2-switch sv2-switch-sm"
                          data-on={promptEnabled}
                          onClick={() => onTogglePromptEnabled(!promptEnabled)}
                        />
                      </div>
                      {promptEnabled && (
                        <div className="sv2-guidance-body">
                          <textarea
                            className="sv2-guidance-textarea"
                            rows={3}
                            maxLength={300}
                            value={clippingPrompt}
                            onChange={(e) => onChangeClippingPrompt(e.target.value)}
                            placeholder={ui(
                              '웃는 표정, 풍경 팬샷, 빠른 액션 위주로 골라줘요. 흔들리는 이동 구간은 빼 주세요'
                            )}
                            aria-label={ui('클리핑 가이드 상세 입력')}
                          />
                          <div className="sv2-guidance-subrow">
                            <span className="sv2-guidance-hint">
                              {ui('장면 선정과 자막 톤에 반영돼요')}
                            </span>
                            <span className="sv2-guidance-count">
                              {clippingPrompt.length}/300
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="sv2-guidance-group">
                      <div className="sv2-guidance-row">
                        <span className="sv2-guidance-title">
                          <Music2 size={13} aria-hidden="true" />
                          <span>{ui('음악 비트 맞춤')}</span>
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={musicAssistEnabled}
                          aria-label={ui('음악 비트 맞춤 클리핑 사용')}
                          className="sv2-switch sv2-switch-sm"
                          data-on={musicAssistEnabled}
                          onClick={() => onToggleMusicAssistEnabled(!musicAssistEnabled)}
                        />
                      </div>
                      {musicAssistEnabled && (
                        <div className="sv2-guidance-body">
                          <input
                            ref={musicInputRef}
                            type="file"
                            accept="audio/*"
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) onPickMusicAssistFile(file);
                              e.target.value = '';
                            }}
                          />
                          {musicAssistFile ? (
                            <div className="sv2-music-assist-file">
                              <div className="sv2-music-assist-info">
                                <span className="sv2-music-assist-name" title={musicAssistFile.name}>
                                  {musicAssistFile.name}
                                </span>
                                <span
                                  className="sv2-music-assist-status"
                                  data-error={musicDecodeError ? 'true' : undefined}
                                >
                                  {isDecodingMusic
                                    ? ui('비트와 피크를 분석하고 있어요…')
                                    : musicDecodeError
                                    ? ui('오디오를 읽지 못해 기본 리듬으로 진행해요')
                                    : musicBeatSummary && musicBeatSummary.beatTimesSec.length > 0
                                    ? ui('{bpm} BPM · 피크 {peaks}개', {
                                        bpm: musicBeatSummary.estimatedBpm || '-',
                                        peaks: musicBeatSummary.energyPeaksSec.length,
                                      })
                                    : ui('비트·에너지 피크에 맞춰 컷을 정렬해요')}
                                </span>
                              </div>
                              <button
                                type="button"
                                className="sv2-music-assist-remove"
                                onClick={onClearMusicAssistFile}
                                aria-label={ui('음악 파일 제거')}
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ) : (
                            <div className="sv2-music-assist-empty">
                              <button
                                type="button"
                                className="sv2-music-assist-pick"
                                onClick={() => musicInputRef.current?.click()}
                              >
                                <Upload size={13} aria-hidden="true" />
                                <span>{ui('음악 파일 선택 (MP3, WAV, M4A)')}</span>
                              </button>
                              {studioBgmFile && (
                                <button
                                  type="button"
                                  className="sv2-music-assist-reuse"
                                  onClick={() => onPickMusicAssistFile(studioBgmFile)}
                                >
                                  {ui('현재 BGM 사용')}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {!isProcessing && isOnboardingActive && onLoadSampleVideos && (
                  <button
                    type="button"
                    className="sv2-sample-btn"
                    onClick={() => void onLoadSampleVideos()}
                    disabled={isLoadingSample}
                    data-tour="onboarding-sample"
                  >
                    <Sparkles size={14} />
                    {isLoadingSample ? ui('샘플을 준비하고 있어요') : ui('샘플 영상으로 시작하기')}
                  </button>
                )}
                {isProcessing ? (
                  <>
                    {(() => {
                      const pct = Math.max(
                        0,
                        Math.min(100, Math.round(analysisProgress?.progressPercent ?? 0))
                      );
                      const etaLabel = formatAnalysisEta(
                        analysisProgress?.estimatedRemainingSec,
                        pct,
                        ui
                      );
                      return (
                        <div className="sv2-dock-progress" aria-live="polite">
                          <div className="sv2-dock-progress-row">
                            <span className="sv2-dock-progress-pct">{pct}%</span>
                            <span className="sv2-dock-progress-eta">{etaLabel}</span>
                          </div>
                          <div
                            className="sv2-progress-bar sv2-dock-progress-bar"
                            role="progressbar"
                            aria-label={ui('AI 분석 진행률')}
                            aria-valuenow={pct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuetext={`${pct}% · ${etaLabel}`}
                          >
                            <div
                              className="sv2-progress-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })()}
                    <button type="button" className="sv2-btn" onClick={onCancel}>
                      {ui('분석 중지')}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="sv2-btn sv2-btn-primary"
                    onClick={onStartAnalysis}
                    disabled={!canRunAnalysis}
                    data-tour="onboarding-analyze"
                    data-tour-ready={videos.length > 0 && !isPreparingVideos ? 'true' : 'false'}
                  >
                    <Scissors size={16} /> {isRerunMode ? ui('AI 컷 다시 분석') : ui('AI 컷 분석')}
                  </button>
                )}
              </div>
            </>
          ) : (
            <SharedVideosPanel
              selectedVideoId={selectedSharedVideo?.id}
              onSelectVideo={onSelectSharedVideo}
            />
          )}
        </PageTransition>
      </div>
    </div>
  );
};

function buildTaskMap(tasks?: VideoTaskProgress[]): Map<string, VideoTaskProgress> {
  const map = new Map<string, VideoTaskProgress>();
  if (!tasks) return map;
  for (const task of tasks) map.set(task.videoId, task);
  return map;
}
