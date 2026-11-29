// components/studio-v2/SeedPoolBar.tsx
// Bounded up-to-4 alternative cut seed pool switcher above the Studio timeline.
// Draws Regenerate directly from the pre-built reasonable variations + clickable slots 1-4.

import { Info, Music2, RefreshCw } from 'lucide-react';
import type { HighlightSeedVariation } from '../../types/video.ts';
import { useI18n } from '../../i18n/index.tsx';
import { Tooltip } from '../ui/Tooltip.tsx';
import { MAX_SEED_POOL_SIZE } from '../../services/seedPoolGenerator.ts';

interface SeedPoolBarProps {
  seeds: HighlightSeedVariation[];
  activeIndex: number;
  locked: boolean;
  onSelectSeed: (index: number) => void;
  onRegenerate: () => void;
}

export function SeedPoolBar({
  seeds,
  activeIndex,
  locked,
  onSelectSeed,
  onRegenerate,
}: SeedPoolBarProps) {
  const { ui } = useI18n();

  if (seeds.length === 0) return null;

  const safeIndex = Math.max(0, Math.min(activeIndex, seeds.length - 1));
  const activeSeed = seeds[safeIndex];
  const canCycle = !locked && seeds.length > 1;
  const slots = Array.from({ length: MAX_SEED_POOL_SIZE }, (_, idx) => idx);

  const poolExplainer = ui(
    '클리퍼가 분석한 후보에서 최대 4가지 합리적인 편집 방향을 찾아두었어요. 슬롯 1~4를 누르거나 다시 뽑기로 바로 비교해 보세요.'
  );

  return (
    <div className="sv2-seed-bar" data-testid="seed-pool-bar">
      <div className="sv2-seed-controls">
        <Tooltip
          content={
            canCycle
              ? ui('찾아둔 대안 편집 풀에서 다음 시드로 바로 전환해요')
              : ui('이 영상에서는 현재 편집 1가지만 유효해요')
          }
        >
          <button
            type="button"
            className="sv2-seed-regen-btn"
            onClick={onRegenerate}
            disabled={!canCycle}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>{ui('다시 뽑기')}</span>
            <span className="sv2-seed-counter">
              {safeIndex + 1}/{seeds.length}
            </span>
          </button>
        </Tooltip>

        <div
          className="sv2-seed-slots"
          role="tablist"
          aria-label={ui('대안 편집 시드 슬롯')}
        >
          {slots.map((slotIdx) => {
            const seed = seeds[slotIdx];
            const isAvailable = Boolean(seed);
            const isActive = slotIdx === safeIndex;
            const slotTooltip = isAvailable
              ? `${slotIdx + 1}. ${ui(seed.label)} — ${ui(seed.rationale)}`
              : ui('현재 영상에서는 {count}가지 뚜렷한 편집만 찾을 수 있어요', {
                  count: seeds.length,
                });

            return (
              <Tooltip key={slotIdx} content={slotTooltip}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={
                    isAvailable
                      ? ui('시드 {num}: {label}', { num: slotIdx + 1, label: ui(seed.label) })
                      : ui('시드 {num} (없음)', { num: slotIdx + 1 })
                  }
                  className="sv2-seed-slot"
                  data-active={isActive}
                  data-edited={Boolean(seed?.isUserEdited)}
                  disabled={locked || !isAvailable}
                  onClick={() => isAvailable && onSelectSeed(slotIdx)}
                >
                  {slotIdx + 1}
                </button>
              </Tooltip>
            );
          })}
        </div>
      </div>

      <div className="sv2-seed-meta">
        <span className="sv2-seed-name">
          {ui(activeSeed.label)}
          {activeSeed.isUserEdited ? ` · ${ui('수정됨')}` : ''}
        </span>
        <span className="sv2-seed-sep" aria-hidden="true">
          ·
        </span>
        <span className="sv2-seed-rationale">{ui(activeSeed.rationale)}</span>
        {typeof activeSeed.beatSyncCount === 'number' && activeSeed.beatSyncCount > 0 && (
          <>
            <span className="sv2-seed-sep" aria-hidden="true">
              ·
            </span>
            <span className="sv2-seed-beat-meta">
              <Music2 size={11} aria-hidden="true" />
              {ui('비트 맞춤 {count}곳', { count: activeSeed.beatSyncCount })}
            </span>
          </>
        )}
      </div>

      <div className="sv2-seed-summary">
        <span className="sv2-seed-found-text">
          {ui('대안 편집 {count}/{max}', { count: seeds.length, max: MAX_SEED_POOL_SIZE })}
        </span>
        <Tooltip content={poolExplainer}>
          <button
            type="button"
            className="sv2-seed-info-btn"
            aria-label={poolExplainer}
          >
            <Info size={13} aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
