import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Link2 } from 'lucide-react';
import type { BlockMatchingStatus, TronBlockRecord } from '../../shared/types.ts';

interface BlockchainPanelProps {
  network: string;
  lastTronSyncMs: number | null;
  blocks: TronBlockRecord[];
}

function formatTs(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function getStatusDisplay(status: BlockMatchingStatus): { label: string; textClass: string } {
  switch (status) {
    case 'EXACT_FULL_MATCH':
      return { label: 'EXACT FULL MATCH', textClass: 'text-[#39B98A]' };
    case 'PARTIAL_SUFFIX_MATCH':
      return { label: 'PARTIAL SUFFIX MATCH', textClass: 'text-[#D6B879]' };
    case 'MISMATCH':
      return { label: 'MISMATCH', textClass: 'text-[#E87979]' };
    case 'PENDING_TRON_CHECK':
    default:
      return { label: 'PENDING TRON CHECK', textClass: 'text-[#9A8CFF]' };
  }
}

export function BlockchainPanel({
  network,
  lastTronSyncMs,
  blocks,
}: BlockchainPanelProps) {
  const [expandedBlock, setExpandedBlock] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1400);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <section id="blockchain" aria-labelledby="blockchain-heading" className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="blockchain-heading" className="text-base font-semibold text-[#F2EDE5]">
            TRON Mainnet Block &amp; Transaction Verification
          </h2>
          <p className="text-xs text-[#777487]">
            Verified directly via TRON Mainnet block queries; custom period-to-block mapping formulas remain unconfigured.
          </p>
        </div>
        <span className="font-mono text-xs text-[#777487] tabular-nums">
          {network} · Last TRON sync: {formatTs(lastTronSyncMs)}
        </span>
      </div>

      <div className="glass-panel overflow-hidden rounded-2xl">
        {blocks.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#777487]">
            Waiting for settled periods to query corresponding TRON Mainnet blocks.
          </div>
        ) : (
          <div className="divide-y divide-[#D6B879]/12">
            {blocks.map((blk) => {
              const statusMeta = getStatusDisplay(blk.matchingStatus);
              const isExpanded = expandedBlock === blk.blockNumber;
              return (
                <div key={blk.blockNumber} className="p-4 sm:px-5">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:flex lg:items-center lg:gap-8">
                      <div>
                        <p className="text-[11px] text-[#777487]">Block Height</p>
                        <p className="mt-0.5 font-mono text-sm font-semibold text-[#F2EDE5] tabular-nums">
                          #{blk.blockNumber.toLocaleString()}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] text-[#777487]">Period ID</p>
                        <p className="mt-0.5 font-mono text-xs font-medium text-[#D6B879] tabular-nums">
                          {blk.associatedPeriodId}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] text-[#777487]">Transactions</p>
                        <p className="mt-0.5 font-mono text-xs font-medium text-[#F2EDE5] tabular-nums">
                          {blk.txCount} txIDs
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] text-[#777487]">Matching Status</p>
                        <p className={`mt-0.5 font-mono text-xs font-semibold ${statusMeta.textClass}`}>
                          {statusMeta.label}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
                      <div className="flex items-center gap-2 font-mono text-xs text-[#777487] tabular-nums">
                        <Link2 className="h-3.5 w-3.5 text-[#9A8CFF]" aria-hidden="true" />
                        <span title={blk.fullBlockId}>
                          {blk.fullBlockId.slice(0, 10)}...{blk.hashTail}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(blk.fullBlockId, `blk-${blk.blockNumber}`)}
                          aria-label={`Copy full TRON block ID for block ${blk.blockNumber}`}
                          className="rounded p-1 text-[#777487] hover:bg-[#211E2B] hover:text-[#F2EDE5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879]"
                        >
                          {copiedKey === `blk-${blk.blockNumber}` ? (
                            <Check className="h-3.5 w-3.5 text-[#39B98A]" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBlock((prev) =>
                            prev === blk.blockNumber ? null : blk.blockNumber,
                          )
                        }
                        aria-expanded={isExpanded}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#D6B879]/20 bg-[#211E2B]/80 px-3 py-1 text-xs font-medium text-[#F2EDE5] hover:border-[#D6B879]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879]"
                      >
                        <span>{isExpanded ? 'Hide txIDs' : 'Inspect txIDs'}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 rounded-xl border border-[#D6B879]/15 bg-[#111019]/75 p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#777487] tabular-nums">
                        <span className="break-all">Full Block ID: {blk.fullBlockId}</span>
                        <span>Block Time: {formatTs(blk.blockTimestamp)}</span>
                      </div>

                      {blk.sampleTxIds.length === 0 ? (
                        <p className="text-xs text-[#777487]">
                          {blk.matchingStatus === 'PENDING_TRON_CHECK'
                            ? 'Queued for TRON Mainnet block query.'
                            : 'No transaction IDs recorded for this block.'}
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {blk.sampleTxIds.map((txId) => (
                            <div
                              key={txId}
                              className="flex items-center justify-between gap-2 rounded-lg bg-[#211E2B]/70 px-2.5 py-1.5 font-mono text-[11px] text-[#F2EDE5] tabular-nums"
                            >
                              <span className="truncate" title={txId}>
                                {txId}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopy(txId, `tx-${txId}`)}
                                aria-label={`Copy transaction ID ${txId}`}
                                className="shrink-0 text-[#777487] hover:text-[#D6B879]"
                              >
                                {copiedKey === `tx-${txId}` ? (
                                  <Check className="h-3 w-3 text-[#39B98A]" aria-hidden="true" />
                                ) : (
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
