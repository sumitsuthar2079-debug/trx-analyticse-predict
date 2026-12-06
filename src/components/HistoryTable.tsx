import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, Search, ShieldCheck } from 'lucide-react';
import type { HistoryPageResponse, PrimaryClassification } from '../../shared/types.ts';

interface HistoryTableProps {
  history: HistoryPageResponse | null;
  isLoading: boolean;
  error: string | null;
  page: number;
  classificationFilter: 'ALL' | PrimaryClassification;
  searchQuery: string;
  onPageChange: (page: number) => void;
  onFilterChange: (filter: 'ALL' | PrimaryClassification) => void;
  onSearchChange: (q: string) => void;
  onRetry: () => void;
}

function formatDateTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function HistoryTable({
  history,
  isLoading,
  error,
  page,
  classificationFilter,
  searchQuery,
  onPageChange,
  onFilterChange,
  onSearchChange,
  onRetry,
}: HistoryTableProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyHash = async (blockId: string) => {
    try {
      await navigator.clipboard.writeText(blockId);
      setCopiedId(blockId);
      setTimeout(() => setCopiedId((prev) => (prev === blockId ? null : prev)), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const records = history?.records ?? [];
  const totalCount = history?.totalCount ?? 0;
  const totalPages = history?.totalPages ?? 1;

  return (
    <section id="history" aria-labelledby="history-heading" className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 id="history-heading" className="text-base font-semibold text-[#F2EDE5]">
            Recent Results
          </h2>
          <p className="font-mono text-xs text-[#777487] tabular-nums">
            Showing up to 30 records per page · {totalCount} total stored · Newest first
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div
            role="group"
            aria-label="Filter history by classification"
            className="inline-flex items-center gap-1 rounded-full border border-[#D6B879]/20 bg-[#211E2B]/80 p-1"
          >
            {(['ALL', 'BIG', 'SMALL'] as const).map((option) => {
              const active = classificationFilter === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => onFilterChange(option)}
                  aria-pressed={active}
                  className={`min-h-[34px] whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] ${
                    active
                      ? 'bg-[#D6B879] text-[#111019] font-semibold'
                      : 'text-[#777487] hover:text-[#F2EDE5]'
                  }`}
                >
                  {option === 'ALL' ? 'All' : option}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <label htmlFor="history-search" className="sr-only">
              Search by Period ID or TRX Block
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#777487]"
              aria-hidden="true"
            />
            <input
              id="history-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Period ID or block..."
              className="min-h-[42px] w-full rounded-full border border-[#D6B879]/20 bg-[#211E2B]/80 pl-9 pr-4 font-mono text-xs text-[#F2EDE5] placeholder-[#777487] focus:border-[#D6B879] focus:outline-none sm:min-h-[38px] sm:w-56"
            />
          </div>
        </div>
      </div>

      <div className="glass-panel overflow-hidden rounded-2xl">
        {error ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-[#E87979]">Unable to load historical records</p>
            <p className="mt-1 text-xs text-[#777487]">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 min-h-[40px] rounded-full border border-[#D6B879]/30 bg-[#211E2B] px-4 py-2 text-xs font-medium text-[#D6B879] hover:border-[#D6B879]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879]"
            >
              Retry Query
            </button>
          </div>
        ) : isLoading && records.length === 0 ? (
          <div className="divide-y divide-[#D6B879]/12" aria-busy="true" aria-label="Loading history records">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div className="h-4 w-36 animate-pulse rounded bg-[#211E2B]" />
                <div className="h-4 w-20 animate-pulse rounded bg-[#211E2B]" />
                <div className="h-4 w-28 animate-pulse rounded bg-[#211E2B]" />
              </div>
            ))}
          </div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-[#F2EDE5]">No matching settled records</p>
            <p className="mt-1 text-xs text-[#777487]">
              {searchQuery || classificationFilter !== 'ALL'
                ? 'Try clearing your search query or switching back to All classifications.'
                : 'Records will appear as soon as the official feed responds.'}
            </p>
            {(searchQuery || classificationFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  onFilterChange('ALL');
                  onSearchChange('');
                }}
                className="mt-4 min-h-[40px] rounded-full border border-[#D6B879]/30 bg-[#211E2B] px-4 py-2 text-xs font-medium text-[#D6B879] hover:border-[#D6B879]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879]"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D6B879]/15 bg-[#111019]/50 text-[#777487]">
                    <th scope="col" className="px-4 py-3 font-medium">Period ID</th>
                    <th scope="col" className="px-4 py-3 font-medium">Last 3 Period Digits</th>
                    <th scope="col" className="px-4 py-3 font-medium">Result Number</th>
                    <th scope="col" className="px-4 py-3 font-medium">BIG / SMALL</th>
                    <th scope="col" className="px-4 py-3 font-medium">Colour</th>
                    <th scope="col" className="px-4 py-3 font-medium text-right">Block Number</th>
                    <th scope="col" className="px-4 py-3 font-medium">Block ID / Hash Tail</th>
                    <th scope="col" className="px-4 py-3 font-medium text-right">Verification Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6B879]/10">
                  {records.map((rec) => {
                    const isBig = rec.classification === 'BIG';
                    const isCopied = copiedId === rec.blockId;
                    const last3 = rec.issueNumber.slice(-3);
                    return (
                      <tr
                        key={rec.issueNumber}
                        className="transition-colors duration-100 hover:bg-[#211E2B]/65"
                      >
                        <td className="px-4 py-2.5 font-mono font-medium text-[#F2EDE5] tabular-nums">
                          {rec.issueNumber}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-[#D6B879] tabular-nums">
                          {last3}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-sm font-bold text-[#F2EDE5] tabular-nums">
                          {rec.number}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`font-mono font-semibold ${
                              isBig ? 'text-[#39B98A]' : 'text-[#E87979]'
                            }`}
                          >
                            {rec.classification}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 capitalize text-[#777487]">
                          {rec.color.replace(',', ' + ')}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[#F2EDE5] tabular-nums">
                          #{rec.blockNumber.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[#777487] tabular-nums">
                          <div className="flex items-center gap-2">
                            <span title={rec.blockId}>
                              {rec.blockId.slice(0, 10)}...{rec.blockId.slice(-10)}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyHash(rec.blockId)}
                              aria-label={`Copy full block ID for period ${rec.issueNumber}`}
                              className="rounded p-1 text-[#777487] hover:bg-[#111019]/70 hover:text-[#F2EDE5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879]"
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5 text-[#39B98A]" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#39B98A] tabular-nums">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Verified · {formatDateTime(rec.blockTimestamp)}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-[#D6B879]/12 md:hidden">
              {records.map((rec) => {
                const isBig = rec.classification === 'BIG';
                const isCopied = copiedId === rec.blockId;
                const last3 = rec.issueNumber.slice(-3);
                return (
                  <div key={rec.issueNumber} className="space-y-2.5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                        <span className="font-semibold text-[#F2EDE5]">{rec.issueNumber}</span>
                        <span className="text-[#D6B879] font-semibold">({last3})</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-xs font-bold tabular-nums">
                        <span className="text-[#F2EDE5]">{rec.number}</span>
                        <span className="text-[#777487]" aria-hidden="true">·</span>
                        <span className={isBig ? 'text-[#39B98A]' : 'text-[#E87979]'}>
                          {rec.classification}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-[#777487]">
                      <span className="capitalize">{rec.color.replace(',', ' + ')}</span>
                      <span className="font-mono tabular-nums text-[#39B98A]">
                        Verified · #{rec.blockNumber.toLocaleString()} · {formatDateTime(rec.blockTimestamp)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#111019]/70 px-3 py-2 font-mono text-[11px] text-[#777487] tabular-nums">
                      <span className="truncate">
                        {rec.blockId.slice(0, 12)}...{rec.blockId.slice(-10)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyHash(rec.blockId)}
                        aria-label={`Copy block ID for period ${rec.issueNumber}`}
                        className="flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded text-[#D6B879]"
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 text-[#39B98A]" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D6B879]/15 bg-[#111019]/50 px-4 py-3 text-xs">
          <span className="font-mono text-[#777487] tabular-nums" data-testid="history-page-info">
            Page {page} of {totalPages}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => onPageChange(page - 1)}
              aria-label="Previous history page"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-[#D6B879]/22 bg-[#211E2B]/80 px-3.5 py-1.5 font-medium text-[#F2EDE5] transition-colors hover:border-[#D6B879]/55 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879]"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages || isLoading}
              onClick={() => onPageChange(page + 1)}
              aria-label="Next history page"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-[#D6B879]/22 bg-[#211E2B]/80 px-3.5 py-1.5 font-medium text-[#F2EDE5] transition-colors hover:border-[#D6B879]/55 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879]"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
