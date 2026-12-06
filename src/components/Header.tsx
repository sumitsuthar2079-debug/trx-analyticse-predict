import { RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';
import type { ConnectionState } from '../../shared/types.ts';

interface HeaderProps {
  connectionState: ConnectionState;
  lastSuccessfulSyncMs: number | null;
  isSyncing: boolean;
  onSyncNow: () => void;
}

const CONNECTION_META: Record<
  ConnectionState,
  { label: string; textClass: string; dotClass: string }
> = {
  LIVE: {
    label: 'LIVE',
    textClass: 'text-[#39B98A]',
    dotClass: 'bg-[#39B98A]',
  },
  CONNECTING: {
    label: 'CONNECTING',
    textClass: 'text-[#9A8CFF]',
    dotClass: 'bg-[#9A8CFF]',
  },
  DELAYED: {
    label: 'DELAYED',
    textClass: 'text-[#D6B879]',
    dotClass: 'bg-[#D6B879]',
  },
  DISCONNECTED: {
    label: 'DISCONNECTED',
    textClass: 'text-[#E87979]',
    dotClass: 'bg-[#E87979]',
  },
  ERROR: {
    label: 'ERROR',
    textClass: 'text-[#E87979]',
    dotClass: 'bg-[#E87979]',
  },
};

function formatSyncClock(ms: number | null): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function Header({
  connectionState,
  lastSuccessfulSyncMs,
  isSyncing,
  onSyncNow,
}: HeaderProps) {
  const status = CONNECTION_META[connectionState];

  return (
    <header className="sticky top-0 z-30 border-b border-[#D6B879]/18 bg-[#111019]/88 backdrop-blur-xl">
      <div className="mx-auto flex h-11 max-w-[1280px] items-center justify-between gap-3 px-4 sm:h-14 sm:gap-8 sm:px-6">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#overview"
          className="shrink-0 whitespace-nowrap text-sm font-semibold tracking-tight text-[#F2EDE5] sm:text-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] rounded"
        >
          TRX ANALYTICS
        </a>

        {/* Zone 2: Clean Single-Line Desktop Nav */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#777487]"
        >
          <a
            href="#overview"
            className="shrink-0 whitespace-nowrap hover:text-[#F2EDE5] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] rounded"
          >
            Overview
          </a>
          <a
            href="#analysis"
            className="shrink-0 whitespace-nowrap hover:text-[#F2EDE5] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] rounded"
          >
            Analysis
          </a>
          <a
            href="#blockchain"
            className="shrink-0 whitespace-nowrap hover:text-[#F2EDE5] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] rounded"
          >
            TRON Chain
          </a>
          <a
            href="#history"
            className="shrink-0 whitespace-nowrap hover:text-[#F2EDE5] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] rounded"
          >
            History
          </a>
          <a
            href="#charts"
            className="shrink-0 whitespace-nowrap hover:text-[#F2EDE5] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] rounded"
          >
            Charts
          </a>
        </nav>

        {/* Zone 3: Telemetry + Sync Action */}
        <div className="flex shrink-0 items-center gap-2.5 sm:gap-4">
          <div
            className="flex items-center gap-1.5 font-mono text-[11px] font-medium tabular-nums sm:gap-2 sm:text-xs"
            aria-live="polite"
            data-testid="connection-status"
          >
            <span className={`h-2 w-2 rounded-full ${status.dotClass}`} aria-hidden="true" />
            <span className={`whitespace-nowrap ${status.textClass}`}>{status.label}</span>
            <span className="hidden lg:inline text-[#777487]">
              · {formatSyncClock(lastSuccessfulSyncMs)}
            </span>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={onSyncNow}
            disabled={isSyncing}
            aria-label="Sync now with official TRX WinGo API"
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#D6B879]/30 bg-[#211E2B]/85 px-3 py-1 text-xs font-medium text-[#F2EDE5] transition-colors duration-150 hover:border-[#D6B879]/60 hover:bg-[#262231] disabled:opacity-60 sm:min-h-[38px] sm:gap-2 sm:px-3.5 sm:py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#D6B879] ${isSyncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isSyncing ? 'Syncing' : 'Sync Now'}</span>
          </motion.button>
        </div>
      </div>

      {/* Compact Single-Line Mobile Nav */}
      <nav
        aria-label="Mobile Navigation"
        className="flex h-8 items-center justify-between gap-3 overflow-x-auto border-t border-[#D6B879]/12 px-4 text-xs font-medium text-[#777487] md:hidden"
      >
        <a
          href="#overview"
          className="shrink-0 whitespace-nowrap hover:text-[#F2EDE5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] rounded"
        >
          Overview
        </a>
        <a
          href="#analysis"
          className="shrink-0 whitespace-nowrap hover:text-[#F2EDE5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] rounded"
        >
          Analysis
        </a>
        <a
          href="#blockchain"
          className="shrink-0 whitespace-nowrap hover:text-[#F2EDE5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] rounded"
        >
          Chain
        </a>
        <a
          href="#history"
          className="shrink-0 whitespace-nowrap text-[#D6B879] hover:text-[#F2EDE5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] rounded"
        >
          History
        </a>
        <a
          href="#charts"
          className="shrink-0 whitespace-nowrap hover:text-[#F2EDE5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879] rounded"
        >
          Charts
        </a>
      </nav>
    </header>
  );
}
