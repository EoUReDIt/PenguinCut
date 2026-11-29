// 제안 0010: 영상 전체 선택에서 쓰지 않은 후보 컷을 타임라인 위에 보여 주고, 누르면 다시 넣는다.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { HighlightSegment } from '../../types/video.ts';
import { useI18n } from '../../i18n/index.tsx';

interface Props {
  candidates: HighlightSegment[];
  locked: boolean;
  onRestore: (candidate: HighlightSegment) => void;
}

const fmt = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

export function UnusedCandidatesStrip({ candidates, locked, onRestore }: Props) {
  const { ui } = useI18n();
  const [open, setOpen] = useState(false);
  if (candidates.length === 0) return null;
  return (
    <div className="sv2-unused" data-testid="unused-candidates">
      <button
        type="button"
        className="sv2-unused-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {ui('쓰지 않은 후보 {count}개', { count: candidates.length })}
      </button>
      {open && (
        <div className="sv2-unused-list" role="list">
          {candidates.map((c) => (
            <button
              key={c.id}
              type="button"
              role="listitem"
              className="sv2-unused-chip"
              disabled={locked}
              title={ui('타임라인에 다시 넣기')}
              aria-label={ui('{name} {start}~{end} 컷을 타임라인에 다시 넣기', {
                name: c.sourceVideoName,
                start: fmt(c.start),
                end: fmt(c.end),
              })}
              onClick={() => onRestore(c)}
            >
              <Plus size={12} aria-hidden="true" />
              <span className="sv2-unused-name">{c.subtitleTitle || c.reason || c.sourceVideoName}</span>
              <span className="sv2-unused-time">
                {fmt(c.start)}–{fmt(c.end)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
