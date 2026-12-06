import { MotionConfig } from 'motion/react';
import { AnalysisPanel } from './components/AnalysisPanel.tsx';
import { BlockchainPanel } from './components/BlockchainPanel.tsx';
import { DynamicIsland } from './components/DynamicIsland.tsx';
import { Header } from './components/Header.tsx';
import { HistoryTable } from './components/HistoryTable.tsx';
import { LiveCharts } from './components/LiveCharts.tsx';
import { PeriodAndPrediction } from './components/PeriodAndPrediction.tsx';
import { PlaceholderModules } from './components/PlaceholderModules.tsx';
import { useTrxDashboard } from './hooks/useTrxDashboard.ts';

export default function App() {
  const {
    dashboard,
    history,
    charts,
    analysis,
    blockchain,
    activeNotification,
    countdownSeconds,
    progressPercent,
    isInitialLoading,
    isChartsLoading,
    isSyncing,
    isHistoryLoading,
    historyError,
    clientNetworkError,
    effectiveConnectionState,
    page,
    classificationFilter,
    searchQuery,
    chartWindow,
    setPage,
    setClassificationFilter,
    setSearchQuery,
    setChartWindow,
    triggerManualSync,
    refreshHistory,
    dismissNotification,
  } = useTrxDashboard();

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#111019] text-[#F2EDE5]">
        <Header
          connectionState={effectiveConnectionState}
          lastSuccessfulSyncMs={dashboard?.lastSuccessfulSyncMs ?? null}
          isSyncing={isSyncing}
          onSyncNow={() => void triggerManualSync()}
        />

        <DynamicIsland
          notification={activeNotification}
          currentIssue={dashboard?.schedule?.current.issueNumber ?? null}
          countdownSeconds={countdownSeconds}
          connectionState={effectiveConnectionState}
          onDismiss={dismissNotification}
        />

        <main className="mx-auto max-w-[1280px] space-y-8 px-4 pt-4 pb-10 sm:px-6 sm:pt-5 sm:pb-12">
          <PeriodAndPrediction
            dashboard={dashboard}
            analysis={analysis}
            countdownSeconds={countdownSeconds}
            progressPercent={progressPercent}
            connectionState={effectiveConnectionState}
            isInitialLoading={isInitialLoading}
            clientNetworkError={clientNetworkError}
            onRetrySync={() => void triggerManualSync()}
          />

          <AnalysisPanel analysis={analysis} />

          <BlockchainPanel
            network={blockchain?.network ?? 'TRON Mainnet'}
            lastTronSyncMs={blockchain?.lastTronSyncMs ?? dashboard?.lastTronSyncMs ?? null}
            blocks={blockchain?.blocks ?? []}
          />

          <LiveCharts
            charts={charts}
            chartWindow={chartWindow}
            onChangeWindow={setChartWindow}
            isLoading={isChartsLoading}
          />

          <HistoryTable
            history={history}
            isLoading={isHistoryLoading}
            error={historyError}
            page={page}
            classificationFilter={classificationFilter}
            searchQuery={searchQuery}
            onPageChange={setPage}
            onFilterChange={setClassificationFilter}
            onSearchChange={setSearchQuery}
            onRetry={() => void refreshHistory()}
          />

          <PlaceholderModules
            patternEngine={dashboard?.engines.pattern}
            trxEngine={dashboard?.engines.trxBlockchain}
          />
        </main>

        <footer className="border-t border-[#D6B879]/15 bg-[#111019]/90">
          <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-4 py-5 text-xs text-[#777487] sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span>TRX ANALYTICS · TrxWinGo_1M Live Platform</span>
            <span>Official Schedule, Settled History &amp; TRON Mainnet Verification</span>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
