import { Layers } from 'lucide-react';
import type { HighWeightedAnalysisPayload } from '../../shared/types.ts';

interface AnalysisPanelProps {
  analysis: HighWeightedAnalysisPayload | null;
}

export function AnalysisPanel({ analysis }: AnalysisPanelProps) {
  const observations = analysis?.observations ?? [];

  return (
    <section id="analysis" aria-labelledby="analysis-heading" className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="analysis-heading" className="text-base font-semibold text-[#F2EDE5]">
            High-Weighted Analysis &amp; Pattern Evidence
          </h2>
          <p className="text-xs text-[#777487]">
            Raw historical pattern counts are measured strictly from verified records and kept separate from weighted aggregation.
          </p>
        </div>
        <span className="font-mono text-xs text-[#D6B879] tabular-nums">
          Status: {analysis?.status ?? 'INSUFFICIENT_DATA'} · Sample N = {analysis?.sampleSize ?? 0}
        </span>
      </div>

      {/* Weighted Aggregation Summary Banner */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-col gap-3 border-b border-[#D6B879]/15 pb-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D6B879]/25 bg-[#111019]/70 text-[#9A8CFF]">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F2EDE5]">
                Weighted Aggregation Module (Untouched Placeholder)
              </h3>
              <p className="mt-0.5 text-xs text-[#777487]">
                {analysis?.specMessage ??
                  'Weighted aggregation remains unconfigured until approved weights and thresholds are supplied.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4 font-mono text-xs tabular-nums">
            <div>
              <span className="text-[#777487]">BIG Score:</span>{' '}
              <span className="text-[#39B98A] font-semibold">
                {analysis?.bigWeightedScore ?? '—'}
              </span>
            </div>
            <div>
              <span className="text-[#777487]">SMALL Score:</span>{' '}
              <span className="text-[#E87979] font-semibold">
                {analysis?.smallWeightedScore ?? '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Raw Pattern Observations Table */}
        {observations.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#777487]">
            Collecting verified historical periods to measure raw pattern frequencies.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {observations.map((obs) => (
              <div
                key={obs.patternId}
                className={`glass-subpanel rounded-xl p-4 transition-colors ${
                  obs.currentlyActive ? 'border-[#D6B879]/45' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-[#F2EDE5]">{obs.patternName}</h4>
                  <span className="font-mono text-[11px] text-[#9A8CFF]">
                    {obs.currentlyActive ? 'Active Now' : obs.sequenceLabel}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                  <div>
                    <p className="text-[11px] text-[#777487]">Seen</p>
                    <p className="mt-0.5 font-semibold text-[#F2EDE5]">{obs.occurrenceCount}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#777487]">Next BIG</p>
                    <p className="mt-0.5 font-semibold text-[#39B98A]">
                      {obs.sampleSize > 0 ? `${obs.followingBigPct}%` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#777487]">Next SMALL</p>
                    <p className="mt-0.5 font-semibold text-[#E87979]">
                      {obs.sampleSize > 0 ? `${obs.followingSmallPct}%` : '—'}
                    </p>
                  </div>
                </div>

                <p className="mt-2.5 border-t border-[#D6B879]/10 pt-2 font-mono text-[11px] text-[#777487] tabular-nums">
                  Follow-up sample: {obs.sampleSize} ({obs.followingBigCount}B / {obs.followingSmallCount}S)
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
