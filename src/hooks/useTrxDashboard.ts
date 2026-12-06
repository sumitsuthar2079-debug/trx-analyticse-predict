import { useCallback, useEffect, useRef, useState } from 'react';
import { computeCountdownSeconds } from '../../shared/wingo.ts';
import type {
  ChartAnalytics,
  ConnectionState,
  DashboardStatePayload,
  HighWeightedAnalysisPayload,
  HistoryPageResponse,
  NotificationRecord,
  PrimaryClassification,
  SyncLogEntry,
  TronBlockRecord,
} from '../../shared/types.ts';

export type ChartWindowOption = '10' | '30' | '100' | 'all';

interface BlockchainPayload {
  network: string;
  lastTronSyncMs: number | null;
  blocks: TronBlockRecord[];
}

interface UseTrxDashboardResult {
  dashboard: DashboardStatePayload | null;
  history: HistoryPageResponse | null;
  charts: ChartAnalytics | null;
  analysis: HighWeightedAnalysisPayload | null;
  blockchain: BlockchainPayload | null;
  activeNotification: NotificationRecord | null;
  syncLogs: SyncLogEntry[];
  countdownSeconds: number;
  progressPercent: number;
  isInitialLoading: boolean;
  isChartsLoading: boolean;
  isSyncing: boolean;
  isHistoryLoading: boolean;
  historyError: string | null;
  clientNetworkError: string | null;
  effectiveConnectionState: ConnectionState;
  page: number;
  classificationFilter: 'ALL' | PrimaryClassification;
  searchQuery: string;
  chartWindow: ChartWindowOption;
  setPage: (page: number) => void;
  setClassificationFilter: (filter: 'ALL' | PrimaryClassification) => void;
  setSearchQuery: (query: string) => void;
  setChartWindow: (windowOption: ChartWindowOption) => void;
  triggerManualSync: () => Promise<void>;
  refreshHistory: () => Promise<void>;
  dismissNotification: (id: number) => Promise<void>;
}

export function useTrxDashboard(): UseTrxDashboardResult {
  const [dashboard, setDashboard] = useState<DashboardStatePayload | null>(null);
  const [history, setHistory] = useState<HistoryPageResponse | null>(null);
  const [charts, setCharts] = useState<ChartAnalytics | null>(null);
  const [analysis, setAnalysis] = useState<HighWeightedAnalysisPayload | null>(null);
  const [blockchain, setBlockchain] = useState<BlockchainPayload | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isChartsLoading, setIsChartsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [clientNetworkError, setClientNetworkError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [classificationFilter, setClassificationFilter] = useState<'ALL' | PrimaryClassification>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [chartWindow, setChartWindow] = useState<ChartWindowOption>('30');

  const [countdownSeconds, setCountdownSeconds] = useState(0);
  const [progressPercent, setProgressPercent] = useState(0);

  const serverOffsetMsRef = useRef(0);
  const lastFetchedIssueRef = useRef<string | null>(null);
  const lastResultIssueRef = useRef<string | null>(null);
  const boundarySyncTriggeredForRef = useRef<string | null>(null);

  const fetchHistory = useCallback(
    async (targetPage: number, filter: 'ALL' | PrimaryClassification, search: string) => {
      setIsHistoryLoading(true);
      setHistoryError(null);
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          pageSize: '30',
          classification: filter,
        });
        if (search.trim()) {
          params.set('search', search.trim());
        }
        const res = await fetch(`/api/history?${params.toString()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`History request failed (${res.status})`);
        const data = (await res.json()) as HistoryPageResponse;
        setHistory(data);
      } catch (err) {
        setHistoryError(err instanceof Error ? err.message : 'Failed to load historical records');
      } finally {
        setIsHistoryLoading(false);
      }
    },
    [],
  );

  const fetchCharts = useCallback(async (windowOpt: ChartWindowOption) => {
    try {
      const res = await fetch(`/api/charts?window=${encodeURIComponent(windowOpt)}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as ChartAnalytics;
      setCharts(data);
    } catch {
      // Preserve last verified charts during temporary network failure
    } finally {
      setIsChartsLoading(false);
    }
  }, []);

  const fetchAnalysisAndBlockchain = useCallback(async () => {
    try {
      const [analysisRes, chainRes, notifRes] = await Promise.all([
        fetch('/api/analysis', { cache: 'no-store' }),
        fetch('/api/blockchain?limit=8', { cache: 'no-store' }),
        fetch('/api/notifications', { cache: 'no-store' }),
      ]);
      if (analysisRes.ok) {
        setAnalysis((await analysisRes.json()) as HighWeightedAnalysisPayload);
      }
      if (chainRes.ok) {
        setBlockchain((await chainRes.json()) as BlockchainPayload);
      }
      if (notifRes.ok) {
        const notifJson = (await notifRes.json()) as { notifications: NotificationRecord[] };
        setNotifications(notifJson.notifications ?? []);
      }
    } catch {
      // Preserve verified snapshots on transient failure
    }
  }, []);

  const fetchSyncLogs = useCallback(async () => {
    try {
      const res = await fetch('/api/sync-logs?limit=10', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { logs: SyncLogEntry[] };
      setSyncLogs(data.logs ?? []);
    } catch {
      // Non-critical diagnostic log fetch
    }
  }, []);

  const dismissNotification = useCallback(async (id: number) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    try {
      await fetch(`/api/notifications/${id}/ack`, { method: 'POST' });
    } catch {
      // Safe best-effort acknowledgement
    }
  }, []);

  const syncTimerFromSchedule = useCallback((nextState: DashboardStatePayload) => {
    const slot = nextState.schedule?.current;
    if (!slot) {
      setCountdownSeconds(0);
      setProgressPercent(0);
      return;
    }
    const offset = nextState.serverTimeMs - Date.now();
    serverOffsetMsRef.current = offset;
    const serverNow = Date.now() + offset;
    const remainingSec = computeCountdownSeconds(slot.endTime, serverNow);
    const durationMs = Math.max(1000, slot.endTime - slot.startTime);
    const elapsedMs = Math.min(durationMs, Math.max(0, serverNow - slot.startTime));
    const pct = Math.min(100, Math.max(0, (elapsedMs / durationMs) * 100));
    setCountdownSeconds(remainingSec);
    setProgressPercent(pct);
  }, []);

  const fetchState = useCallback(
    async (alsoRefreshDataIfChanged: boolean = true) => {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (!res.ok) throw new Error(`State request failed (${res.status})`);
        const nextState = (await res.json()) as DashboardStatePayload;

        syncTimerFromSchedule(nextState);
        setDashboard(nextState);
        setClientNetworkError(null);

        const nextCurrentIssue = nextState.schedule?.current.issueNumber ?? null;
        const nextLatestResultIssue = nextState.latestResult?.issueNumber ?? null;

        const periodChanged =
          nextCurrentIssue !== null && nextCurrentIssue !== lastFetchedIssueRef.current;
        const resultChanged =
          nextLatestResultIssue !== null && nextLatestResultIssue !== lastResultIssueRef.current;

        if (periodChanged) lastFetchedIssueRef.current = nextCurrentIssue;
        if (resultChanged) lastResultIssueRef.current = nextLatestResultIssue;

        if (alsoRefreshDataIfChanged && (periodChanged || resultChanged)) {
          await Promise.all([
            fetchHistory(page, classificationFilter, searchQuery),
            fetchCharts(chartWindow),
            fetchAnalysisAndBlockchain(),
            fetchSyncLogs(),
          ]);
        } else {
          // Periodically refresh notifications/blockchain in case async TronGrid finished
          void fetchAnalysisAndBlockchain();
        }
      } catch (err) {
        setClientNetworkError(
          err instanceof Error ? err.message : 'Unable to reach backend synchronization service',
        );
      } finally {
        setIsInitialLoading(false);
      }
    },
    [
      chartWindow,
      classificationFilter,
      fetchAnalysisAndBlockchain,
      fetchCharts,
      fetchHistory,
      fetchSyncLogs,
      page,
      searchQuery,
      syncTimerFromSchedule,
    ],
  );

  const triggerManualSync = useCallback(async () => {
    setIsSyncing(true);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`Sync failed (${res.status})`);
      const nextState = (await res.json()) as DashboardStatePayload;
      syncTimerFromSchedule(nextState);
      setDashboard(nextState);
      setClientNetworkError(null);
      await Promise.all([
        fetchHistory(page, classificationFilter, searchQuery),
        fetchCharts(chartWindow),
        fetchAnalysisAndBlockchain(),
        fetchSyncLogs(),
      ]);
    } catch (err) {
      setClientNetworkError(err instanceof Error ? err.message : 'Manual sync failed');
    } finally {
      setIsSyncing(false);
    }
  }, [
    chartWindow,
    classificationFilter,
    fetchAnalysisAndBlockchain,
    fetchCharts,
    fetchHistory,
    fetchSyncLogs,
    page,
    searchQuery,
  ]);

  useEffect(() => {
    void fetchState(false);
    void fetchHistory(1, 'ALL', '');
    void fetchCharts('30');
    void fetchAnalysisAndBlockchain();
    void fetchSyncLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void fetchHistory(page, classificationFilter, searchQuery);
  }, [page, classificationFilter, searchQuery, fetchHistory]);

  useEffect(() => {
    void fetchCharts(chartWindow);
  }, [chartWindow, fetchCharts]);

  useEffect(() => {
    const interval = setInterval(() => {
      void fetchState(true);
    }, 3000);
    return () => clearInterval(interval);
  }, [fetchState]);

  useEffect(() => {
    const handleRecover = () => {
      if (document.visibilityState === 'visible') {
        void triggerManualSync();
      }
    };
    window.addEventListener('online', handleRecover);
    document.addEventListener('visibilitychange', handleRecover);
    return () => {
      window.removeEventListener('online', handleRecover);
      document.removeEventListener('visibilitychange', handleRecover);
    };
  }, [triggerManualSync]);

  useEffect(() => {
    const updateTimer = () => {
      const slot = dashboard?.schedule?.current;
      if (!slot) {
        setCountdownSeconds(0);
        setProgressPercent(0);
        return;
      }

      const serverNow = Date.now() + serverOffsetMsRef.current;
      const remainingSec = computeCountdownSeconds(slot.endTime, serverNow);
      const durationMs = Math.max(1000, slot.endTime - slot.startTime);
      const elapsedMs = Math.min(durationMs, Math.max(0, serverNow - slot.startTime));
      const pct = Math.min(100, Math.max(0, (elapsedMs / durationMs) * 100));

      setCountdownSeconds(remainingSec);
      setProgressPercent(pct);

      if (remainingSec === 0 && boundarySyncTriggeredForRef.current !== slot.issueNumber) {
        boundarySyncTriggeredForRef.current = slot.issueNumber;
        void triggerManualSync();
      }
    };

    updateTimer();
    const timer = setInterval(updateTimer, 250);
    return () => clearInterval(timer);
  }, [dashboard?.schedule?.current, triggerManualSync]);

  const effectiveConnectionState: ConnectionState = clientNetworkError
    ? 'DISCONNECTED'
    : dashboard?.connectionState ?? 'CONNECTING';

  return {
    dashboard,
    history,
    charts,
    analysis,
    blockchain,
    activeNotification: notifications[0] ?? null,
    syncLogs,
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
    setPage: (p) => setPage(Math.max(1, p)),
    setClassificationFilter: (f) => {
      setPage(1);
      setClassificationFilter(f);
    },
    setSearchQuery: (q) => {
      setPage(1);
      setSearchQuery(q);
    },
    setChartWindow,
    triggerManualSync,
    refreshHistory: () => fetchHistory(page, classificationFilter, searchQuery),
    dismissNotification,
  };
}
