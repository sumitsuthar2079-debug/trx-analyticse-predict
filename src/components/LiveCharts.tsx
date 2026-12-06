import { useState } from 'react';
import type { ChartAnalytics, SequencePoint } from '../../shared/types.ts';
import type { ChartWindowOption } from '../hooks/useTrxDashboard.ts';

interface LiveChartsProps {
  charts: ChartAnalytics | null;
  chartWindow: ChartWindowOption;
  onChangeWindow: (win: ChartWindowOption) => void;
  isLoading: boolean;
}

const WINDOW_OPTIONS: Array<{ value: ChartWindowOption; label: string }> = [
  { value: '10', label: 'Last 10' },
  { value: '30', label: 'Last 30' },
  { value: '100', label: 'Last 100' },
  { value: 'all', label: 'All Stored' },
];

export function LiveCharts({
  charts,
  chartWindow,
  onChangeWindow,
  isLoading,
}: LiveChartsProps) {
  const [selectedPoint, setSelectedPoint] = useState<SequencePoint | null>(null);

  const activePoint =
    selectedPoint ?? (charts && charts.sequence.length > 0 ? charts.sequence[charts.sequence.length - 1] : null);

  return (
    <section id="charts" aria-labelledby="charts-heading" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="charts-heading" className="text-base font-semibold text-[#F2EDE5]">
            Verified Historical Charts
          </h2>
          <p className="font-mono text-xs text-[#777487] tabular-nums" data-testid="chart-sample-size">
            Sample size: {charts?.sampleSize ?? 0} verified settled periods
          </p>
        </div>

        <div
          role="group"
          aria-label="Chart sample window"
          className="inline-flex w-full sm:w-auto items-center gap-1 rounded-full border border-[#D6B879]/20 bg-[#211E2B]/80 p-1"
        >
          {WINDOW_OPTIONS.map((opt) => {
            const active = chartWindow === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeWindow(opt.value)}
                aria-pressed={active}
                className={`flex-1 sm:flex-initial min-h-[34px] whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] ${
                  active
                    ? 'bg-[#D6B879] text-[#111019] font-semibold'
                    : 'text-[#777487] hover:text-[#F2EDE5]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading && !charts ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" aria-busy="true">
          <div className="glass-panel h-60 animate-pulse rounded-2xl" />
          <div className="glass-panel h-60 animate-pulse rounded-2xl" />
          <div className="glass-panel h-60 animate-pulse rounded-2xl" />
          <div className="glass-panel h-60 animate-pulse rounded-2xl" />
        </div>
      ) : !charts || charts.sampleSize === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-[#F2EDE5]">No verified chart data available yet</p>
          <p className="mt-1 text-xs text-[#777487]">
            Charts populate strictly from settled official TrxWinGo_1M records stored in the database.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* 1. BIG vs SMALL Distribution */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#F2EDE5]">
                BIG vs SMALL Distribution
              </h3>
              <span className="font-mono text-xs text-[#777487] tabular-nums">
                N = {charts.sampleSize}
              </span>
            </div>

            <div className="mt-5 space-y-4">
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <div>
                  <span className="text-xs text-[#777487]">BIG (5–9)</span>
                  <p className="text-xl font-bold text-[#39B98A]">
                    {charts.bigPercentage}%{' '}
                    <span className="text-xs font-normal text-[#777487]">({charts.bigCount})</span>
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs text-[#777487]">SMALL (0–4)</span>
                  <p className="text-xl font-bold text-[#E87979]">
                    {charts.smallPercentage}%{' '}
                    <span className="text-xs font-normal text-[#777487]">({charts.smallCount})</span>
                  </p>
                </div>
              </div>

              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#111019]/80">
                <div
                  className="bg-[#39B98A] transition-all duration-300"
                  style={{ width: `${charts.bigPercentage}%` }}
                  aria-label={`BIG ${charts.bigPercentage}%`}
                />
                <div
                  className="bg-[#E87979] transition-all duration-300"
                  style={{ width: `${charts.smallPercentage}%` }}
                  aria-label={`SMALL ${charts.smallPercentage}%`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-[#D6B879]/15 pt-4 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-[#777487]">Active Streak</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                      charts.currentStreak.classification === 'BIG'
                        ? 'text-[#39B98A]'
                        : 'text-[#E87979]'
                    }`}
                  >
                    {charts.currentStreak.length}x {charts.currentStreak.classification ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[#777487]">Max BIG / SMALL</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[#F2EDE5] tabular-nums">
                    {charts.longestBigStreak} / {charts.longestSmallStreak}
                  </p>
                </div>
                <div>
                  <p className="text-[#777487]">Continuity</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[#F2EDE5] tabular-nums">
                    {charts.continuityRatePct}%
                  </p>
                </div>
                <div>
                  <p className="text-[#777487]">Alternation</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[#F2EDE5] tabular-nums">
                    {charts.alternationRatePct}%
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Recent Result Sequence */}
          <div className="glass-panel flex flex-col justify-between rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#F2EDE5]">
                Chronological Result Sequence
              </h3>
              {activePoint && (
                <span className="font-mono text-xs text-[#D6B879] tabular-nums">
                  #{activePoint.issueNumber.slice(-6)} · {activePoint.number} ({activePoint.classification})
                </span>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              {charts.sequence.slice(-30).map((pt) => {
                const isBig = pt.classification === 'BIG';
                const isSelected = activePoint?.issueNumber === pt.issueNumber;
                return (
                  <button
                    key={pt.issueNumber}
                    type="button"
                    onClick={() => setSelectedPoint(pt)}
                    onMouseEnter={() => setSelectedPoint(pt)}
                    aria-label={`Period ${pt.issueNumber}, digit ${pt.number}, ${pt.classification}`}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border font-mono text-xs font-bold tabular-nums transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] ${
                      isBig
                        ? 'border-[#39B98A]/35 bg-[#39B98A]/15 text-[#39B98A]'
                        : 'border-[#E87979]/35 bg-[#E87979]/15 text-[#E87979]'
                    } ${isSelected ? 'ring-1 ring-[#D6B879] scale-105' : 'hover:scale-105'}`}
                  >
                    {pt.number}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#D6B879]/15 pt-3 text-xs text-[#777487]">
              <span>Oldest shown &rarr; Newest settled</span>
              <span className="font-mono tabular-nums">
                Showing {Math.min(30, charts.sequence.length)} of {charts.sampleSize}
              </span>
            </div>
          </div>

          {/* 3. Rolling Trend SVG */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#F2EDE5]">
                Rolling BIG Ratio Trend
              </h3>
              <div className="flex items-center gap-4 text-xs text-[#777487]">
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3 bg-[#D6B879]" aria-hidden="true" />
                  5-Period
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3 bg-[#9A8CFF]" aria-hidden="true" />
                  10-Period
                </span>
              </div>
            </div>

            <div className="mt-4">
              <RollingTrendSvg data={charts.rollingTrend.slice(-40)} />
            </div>
          </div>

          {/* 4. Digit Frequency (0-9) */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#F2EDE5]">
                Digit Frequency (0–9) &amp; Streak Runs
              </h3>
              <span className="font-mono text-xs text-[#777487] tabular-nums">
                {charts.streakDistribution.length} run lengths
              </span>
            </div>

            <div className="mt-4 grid grid-cols-10 gap-1.5 items-end h-28 pt-2">
              {(() => {
                const maxDigitCount = Math.max(
                  1,
                  ...charts.digitDistribution.map((d) => d.count),
                );
                return charts.digitDistribution.map((d) => {
                  const pctHeight = Math.max(8, Math.round((d.count / maxDigitCount) * 100));
                  const isBig = d.classification === 'BIG';
                  return (
                    <div
                      key={d.digit}
                      className="flex h-full flex-col items-center justify-end gap-1"
                      title={`Digit ${d.digit} (${d.classification}): ${d.count} times (${d.percentage}%)`}
                    >
                      <span className="font-mono text-[10px] text-[#777487] tabular-nums">
                        {d.count}
                      </span>
                      <div className="flex w-full flex-1 items-end">
                        <div
                          className={`w-full rounded-t ${
                            isBig ? 'bg-[#39B98A]/80' : 'bg-[#E87979]/80'
                          }`}
                          style={{ height: `${pctHeight}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#F2EDE5] tabular-nums">
                        {d.digit}
                      </span>
                    </div>
                  );
                });
              })()}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#D6B879]/15 pt-3 text-xs text-[#777487] font-mono tabular-nums">
              {charts.streakDistribution.slice(0, 6).map((s) => (
                <span key={s.length}>
                  L{s.length}: <strong className="text-[#39B98A]">{s.bigRuns}B</strong>/
                  <strong className="text-[#E87979]">{s.smallRuns}S</strong>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function RollingTrendSvg({ data }: { data: ChartAnalytics['rollingTrend'] }) {
  if (data.length < 2) {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-[#D6B879]/20 text-xs text-[#777487]">
        Need at least 2 settled records to plot rolling trend.
      </div>
    );
  }

  const width = 520;
  const height = 148;
  const padX = 28;
  const padY = 14;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const toX = (idx: number) =>
    padX + (idx / Math.max(1, data.length - 1)) * plotW;
  const toY = (pct: number) =>
    padY + ((100 - Math.min(100, Math.max(0, pct))) / 100) * plotH;

  const line5 = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(d.rolling5BigPct).toFixed(1)}`)
    .join(' ');
  const line10 = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(d.rolling10BigPct).toFixed(1)}`)
    .join(' ');

  const y50 = toY(50);
  const latest = data[data.length - 1];

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-36 w-full overflow-visible"
        role="img"
        aria-label="Rolling 5-period and 10-period BIG percentage trend chart"
      >
        <line x1={padX} y1={toY(100)} x2={width - padX} y2={toY(100)} stroke="rgba(214,184,121,0.16)" strokeWidth="1" />
        <line
          x1={padX}
          y1={y50}
          x2={width - padX}
          y2={y50}
          stroke="#D6B879"
          strokeOpacity="0.35"
          strokeDasharray="4 4"
          strokeWidth="1"
        />
        <line x1={padX} y1={toY(0)} x2={width - padX} y2={toY(0)} stroke="rgba(214,184,121,0.16)" strokeWidth="1" />

        <text x="0" y={toY(100) + 3} fill="#777487" fontSize="10" fontFamily="JetBrains Mono">
          100
        </text>
        <text x="6" y={y50 + 3} fill="#777487" fontSize="10" fontFamily="JetBrains Mono">
          50
        </text>
        <text x="12" y={toY(0) + 3} fill="#777487" fontSize="10" fontFamily="JetBrains Mono">
          0
        </text>

        <path d={line10} fill="none" stroke="#9A8CFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d={line5} fill="none" stroke="#D6B879" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="flex items-center justify-between border-t border-[#D6B879]/15 pt-2 font-mono text-xs text-[#777487] tabular-nums">
        <span>Latest 5P BIG: {latest.rolling5BigPct}%</span>
        <span>Latest 10P BIG: {latest.rolling10BigPct}%</span>
      </div>
    </div>
  );
}
