import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AuthoritativeSchedule,
  BlockMatchingStatus,
  NotificationEventType,
  NotificationRecord,
  PrimaryClassification,
  SettledResultRecord,
  SyncLogEntry,
  TronBlockRecord,
} from '../shared/types.ts';
import type { PersistedPredictionSnapshot } from '../shared/predictionState.ts';

const DEFAULT_DB_DIR = path.resolve(process.cwd(), 'data');
const DEFAULT_DB_PATH = path.join(DEFAULT_DB_DIR, 'trx_analytics.db');

export interface HistoryQueryOptions {
  page: number;
  pageSize: number;
  classification?: 'ALL' | PrimaryClassification;
  search?: string;
}

export class TrxDatabase {
  private readonly db: DatabaseSync;

  constructor(dbPath: string = DEFAULT_DB_PATH) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initializeSchema();
  }

  private initializeSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS periods (
        issue_number TEXT PRIMARY KEY,
        game_code TEXT NOT NULL,
        interval_minute REAL NOT NULL,
        start_time INTEGER NOT NULL,
        end_time INTEGER NOT NULL,
        state INTEGER NOT NULL,
        slot_role TEXT NOT NULL,
        discovered_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_periods_end_time ON periods(end_time DESC);

      CREATE TABLE IF NOT EXISTS results (
        issue_number TEXT PRIMARY KEY,
        number INTEGER NOT NULL CHECK(number >= 0 AND number <= 9),
        classification TEXT NOT NULL CHECK(classification IN ('BIG', 'SMALL')),
        color TEXT NOT NULL,
        premium TEXT NOT NULL,
        sum_value INTEGER NOT NULL,
        block_number INTEGER NOT NULL,
        block_id TEXT NOT NULL,
        block_timestamp INTEGER NOT NULL,
        verification_status TEXT NOT NULL DEFAULT 'OFFICIAL_SETTLED',
        source_service_time INTEGER,
        settled_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_results_issue_desc ON results(issue_number DESC);
      CREATE INDEX IF NOT EXISTS idx_results_classification ON results(classification, issue_number DESC);
      CREATE INDEX IF NOT EXISTS idx_results_block_number ON results(block_number DESC);

      CREATE TABLE IF NOT EXISTS blockchain_blocks (
        block_number INTEGER PRIMARY KEY,
        block_id TEXT NOT NULL UNIQUE,
        block_timestamp INTEGER NOT NULL,
        period_id TEXT NOT NULL,
        tx_count INTEGER NOT NULL DEFAULT 0,
        verification_status TEXT NOT NULL DEFAULT 'OFFICIAL_SOURCE_RECORDED',
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_blocks_period_id ON blockchain_blocks(period_id);

      CREATE TABLE IF NOT EXISTS blockchain_transactions (
        tx_id TEXT PRIMARY KEY,
        block_number INTEGER NOT NULL,
        period_id TEXT NOT NULL,
        raw_payload TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (block_number) REFERENCES blockchain_blocks(block_number) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_tx_block_number ON blockchain_transactions(block_number);
      CREATE INDEX IF NOT EXISTS idx_tx_period_id ON blockchain_transactions(period_id);

      CREATE TABLE IF NOT EXISTS predictions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game_mode TEXT NOT NULL,
        period_id TEXT NOT NULL,
        prediction_value TEXT NOT NULL CHECK(prediction_value IN ('BIG', 'SMALL')),
        calculation_version TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('PENDING', 'LOCKED', 'WIN', 'LOSS', 'UNVERIFIED')),
        created_at INTEGER NOT NULL,
        locked_at INTEGER,
        UNIQUE(game_mode, period_id)
      );

      CREATE TABLE IF NOT EXISTS pattern_statistics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pattern_name TEXT NOT NULL,
        calculation_version TEXT NOT NULL,
        sample_size INTEGER NOT NULL DEFAULT 0,
        stats_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE(pattern_name, calculation_version)
      );

      CREATE TABLE IF NOT EXISTS sync_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        endpoint TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('SUCCESS', 'ERROR')),
        http_status INTEGER,
        records_synced INTEGER NOT NULL DEFAULT 0,
        latency_ms INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sync_logs_created_at ON sync_logs(created_at DESC);

      CREATE TABLE IF NOT EXISTS notification_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        period_id TEXT NOT NULL,
        event_type TEXT NOT NULL CHECK(event_type IN ('WIN', 'LOSS', 'RESULT_VERIFIED', 'RESULT_PENDING', 'API_DISCONNECTED', 'API_RECOVERED')),
        payload_json TEXT NOT NULL,
        acknowledged INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        UNIQUE(period_id, event_type)
      );
    `);

    // Safe additive schema migrations for existing SQLite databases
    const blockCols = this.db
      .prepare(`PRAGMA table_info(blockchain_blocks)`)
      .all() as Array<{ name: string }>;
    if (!blockCols.some((c) => c.name === 'last_sync_ms')) {
      this.db.exec(`ALTER TABLE blockchain_blocks ADD COLUMN last_sync_ms INTEGER NOT NULL DEFAULT 0;`);
    }

    const notifTable = this.db
      .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'notification_logs'`)
      .get() as { sql?: string } | undefined;
    if (notifTable?.sql && !notifTable.sql.includes('RESULT_VERIFIED')) {
      this.db.exec(`
        ALTER TABLE notification_logs RENAME TO notification_logs_legacy;
        CREATE TABLE notification_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          period_id TEXT NOT NULL,
          event_type TEXT NOT NULL CHECK(event_type IN ('WIN', 'LOSS', 'RESULT_VERIFIED', 'RESULT_PENDING', 'API_DISCONNECTED', 'API_RECOVERED')),
          payload_json TEXT NOT NULL,
          acknowledged INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL,
          UNIQUE(period_id, event_type)
        );
        INSERT OR IGNORE INTO notification_logs (period_id, event_type, payload_json, acknowledged, created_at)
        SELECT period_id, event_type, payload_json, acknowledged, created_at FROM notification_logs_legacy;
        DROP TABLE notification_logs_legacy;
      `);
    }

    // Legacy RESULT_VERIFIED rows without locked predictions should not replay in the new WIN/LOSS/PENDING DynamicIsland flow
    this.db.exec(`
      UPDATE notification_logs
      SET acknowledged = 1
      WHERE event_type = 'RESULT_VERIFIED' AND acknowledged = 0;
    `);
  }

  public upsertSchedulePeriods(schedule: AuthoritativeSchedule): void {
    const now = Date.now();
    const stmt = this.db.prepare(`
      INSERT INTO periods (
        issue_number, game_code, interval_minute, start_time, end_time, state, slot_role, discovered_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(issue_number) DO UPDATE SET
        start_time = excluded.start_time,
        end_time = excluded.end_time,
        state = excluded.state,
        slot_role = excluded.slot_role,
        updated_at = excluded.updated_at
    `);

    const slots: Array<{ role: string; slot: AuthoritativeSchedule['current'] }> = [
      { role: 'previous', slot: schedule.previous },
      { role: 'current', slot: schedule.current },
      { role: 'next', slot: schedule.next },
    ];

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const { role, slot } of slots) {
        stmt.run(
          slot.issueNumber,
          schedule.gameCode,
          schedule.intervalMinute,
          slot.startTime,
          slot.endTime,
          schedule.state,
          role,
          now,
          now,
        );
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Idempotently inserts newly settled results and associated TRX block metadata.
   * Preserves previously verified records without accidental modification or deletion.
   */
  public upsertSettledResults(
    records: SettledResultRecord[],
    sourceServiceTime: number | null,
  ): number {
    if (records.length === 0) return 0;
    const now = Date.now();

    const insertResult = this.db.prepare(`
      INSERT OR IGNORE INTO results (
        issue_number, number, classification, color, premium, sum_value,
        block_number, block_id, block_timestamp, verification_status, source_service_time, settled_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertBlock = this.db.prepare(`
      INSERT OR IGNORE INTO blockchain_blocks (
        block_number, block_id, block_timestamp, period_id, tx_count, verification_status, created_at
      ) VALUES (?, ?, ?, ?, 0, 'OFFICIAL_SOURCE_RECORDED', ?)
    `);

    let insertedCount = 0;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const r of records) {
        const res = insertResult.run(
          r.issueNumber,
          r.number,
          r.classification,
          r.color,
          r.premium,
          r.sumValue,
          r.blockNumber,
          r.blockId,
          r.blockTimestamp,
          r.verificationStatus,
          sourceServiceTime,
          r.settledAtMs,
        );
        if (Number(res.changes) > 0) {
          insertedCount++;
        }

        insertBlock.run(
          r.blockNumber,
          r.blockId,
          r.blockTimestamp,
          r.issueNumber,
          now,
        );
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return insertedCount;
  }

  public getLatestResult(): SettledResultRecord | null {
    const row = this.db
      .prepare(`
        SELECT issue_number, number, classification, color, premium, sum_value,
               block_number, block_id, block_timestamp, verification_status, settled_at
        FROM results
        ORDER BY issue_number DESC
        LIMIT 1
      `)
      .get() as Record<string, unknown> | undefined;

    return row ? this.mapResultRow(row) : null;
  }

  public getResultByIssueNumber(issueNumber: string): SettledResultRecord | null {
    const row = this.db
      .prepare(`
        SELECT issue_number, number, classification, color, premium, sum_value,
               block_number, block_id, block_timestamp, verification_status, settled_at
        FROM results
        WHERE issue_number = ?
        LIMIT 1
      `)
      .get(issueNumber) as Record<string, unknown> | undefined;

    return row ? this.mapResultRow(row) : null;
  }

  public getPredictionForPeriod(
    gameMode: string,
    periodId: string,
  ): PersistedPredictionSnapshot | null {
    const row = this.db
      .prepare(`
        SELECT period_id, prediction_value, calculation_version, status, locked_at
        FROM predictions
        WHERE game_mode = ? AND period_id = ?
        LIMIT 1
      `)
      .get(gameMode, periodId) as Record<string, unknown> | undefined;

    if (!row) return null;

    const rawStatus = String(row.status);
    const status: PersistedPredictionSnapshot['status'] =
      rawStatus === 'LOCKED' ||
      rawStatus === 'WIN' ||
      rawStatus === 'LOSS' ||
      rawStatus === 'UNVERIFIED'
        ? rawStatus
        : 'PENDING';

    return {
      periodId: String(row.period_id),
      predictionValue: row.prediction_value === 'BIG' ? 'BIG' : 'SMALL',
      calculationVersion: String(row.calculation_version),
      status,
      lockedAt: row.locked_at === null ? null : Number(row.locked_at),
    };
  }

  /**
   * Evaluates a persisted prediction only when an official settled result exists
   * for the exact matching period_id. Never creates predictions from scratch.
   */
  public settlePredictionIfPending(
    gameMode: string,
    periodId: string,
    actualClassification: PrimaryClassification,
  ): { predictionValue: PrimaryClassification; status: 'WIN' | 'LOSS' } | null {
    const existing = this.getPredictionForPeriod(gameMode, periodId);
    if (!existing) return null;

    if (existing.status === 'WIN' || existing.status === 'LOSS') {
      return {
        predictionValue: existing.predictionValue,
        status: existing.status,
      };
    }

    if (existing.status === 'UNVERIFIED') {
      return null;
    }

    const nextStatus: 'WIN' | 'LOSS' =
      existing.predictionValue === actualClassification ? 'WIN' : 'LOSS';

    this.db
      .prepare(`
        UPDATE predictions
        SET status = ?
        WHERE game_mode = ? AND period_id = ?
      `)
      .run(nextStatus, gameMode, periodId);

    return {
      predictionValue: existing.predictionValue,
      status: nextStatus,
    };
  }

  public getTotalResultCount(): number {
    const row = this.db.prepare(`SELECT COUNT(*) as cnt FROM results`).get() as { cnt: number };
    return Number(row?.cnt ?? 0);
  }

  public getHistoryPage(options: HistoryQueryOptions): {
    records: SettledResultRecord[];
    totalCount: number;
    page: number;
    pageSize: number;
    totalPages: number;
  } {
    const pageSize = Math.min(Math.max(1, Math.floor(options.pageSize)), 100);
    const requestedPage = Math.max(1, Math.floor(options.page));
    const whereClauses: string[] = [];
    const params: Array<string | number> = [];

    if (options.classification === 'BIG' || options.classification === 'SMALL') {
      whereClauses.push('classification = ?');
      params.push(options.classification);
    }

    const cleanSearch = options.search?.trim() ?? '';
    if (cleanSearch.length > 0) {
      const escaped = cleanSearch.replace(/[%_\\]/g, '\\$&');
      const pattern = `%${escaped}%`;
      whereClauses.push(
        `(issue_number LIKE ? ESCAPE '\\' OR CAST(block_number AS TEXT) LIKE ? ESCAPE '\\' OR block_id LIKE ? ESCAPE '\\')`,
      );
      params.push(pattern, pattern, pattern);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(`SELECT COUNT(*) as cnt FROM results ${whereSql}`)
      .get(...params) as { cnt: number };

    const totalCount = Number(countRow?.cnt ?? 0);
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const safePage = Math.min(requestedPage, totalPages);
    const offset = (safePage - 1) * pageSize;

    const rows = this.db
      .prepare(`
        SELECT issue_number, number, classification, color, premium, sum_value,
               block_number, block_id, block_timestamp, verification_status, settled_at
        FROM results
        ${whereSql}
        ORDER BY issue_number DESC
        LIMIT ? OFFSET ?
      `)
      .all(...params, pageSize, offset) as Array<Record<string, unknown>>;

    return {
      records: rows.map((row) => this.mapResultRow(row)),
      totalCount,
      page: safePage,
      pageSize,
      totalPages,
    };
  }

  public getRecentSettledRecords(limit: number | null): SettledResultRecord[] {
    const rows =
      limit === null
        ? (this.db
            .prepare(`
              SELECT issue_number, number, classification, color, premium, sum_value,
                     block_number, block_id, block_timestamp, verification_status, settled_at
              FROM results
              ORDER BY issue_number ASC
            `)
            .all() as Array<Record<string, unknown>>)
        : (this.db
            .prepare(`
              SELECT issue_number, number, classification, color, premium, sum_value,
                     block_number, block_id, block_timestamp, verification_status, settled_at
              FROM results
              ORDER BY issue_number DESC
              LIMIT ?
            `)
            .all(Math.max(1, Math.min(limit, 5000))) as Array<Record<string, unknown>>).reverse();

    return rows.map((row) => this.mapResultRow(row));
  }

  public recordSyncLog(entry: {
    endpoint: string;
    status: 'SUCCESS' | 'ERROR';
    httpStatus: number | null;
    recordsSynced: number;
    latencyMs: number;
    errorMessage: string | null;
  }): void {
    const now = Date.now();
    this.db
      .prepare(`
        INSERT INTO sync_logs (
          endpoint, status, http_status, records_synced, latency_ms, error_message, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        entry.endpoint,
        entry.status,
        entry.httpStatus,
        entry.recordsSynced,
        entry.latencyMs,
        entry.errorMessage,
        now,
      );
  }

  public getRecentSyncLogs(limit: number = 25): SyncLogEntry[] {
    const safeLimit = Math.max(1, Math.min(limit, 100));
    const rows = this.db
      .prepare(`
        SELECT id, endpoint, status, http_status, records_synced, latency_ms, error_message, created_at
        FROM sync_logs
        ORDER BY id DESC
        LIMIT ?
      `)
      .all(safeLimit) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: Number(r.id),
      endpoint: String(r.endpoint),
      status: r.status === 'SUCCESS' ? 'SUCCESS' : 'ERROR',
      httpStatus: r.http_status === null ? null : Number(r.http_status),
      recordsSynced: Number(r.records_synced),
      latencyMs: Number(r.latency_ms),
      errorMessage: r.error_message === null ? null : String(r.error_message),
      createdAtMs: Number(r.created_at),
    }));
  }

  public getUnenrichedBlocks(limit: number = 2): Array<{
    blockNumber: number;
    blockId: string;
    periodId: string;
  }> {
    const safeLimit = Math.max(1, Math.min(limit, 10));
    const rows = this.db
      .prepare(`
        SELECT block_number, block_id, period_id
        FROM blockchain_blocks
        WHERE verification_status = 'OFFICIAL_SOURCE_RECORDED'
        ORDER BY block_number DESC
        LIMIT ?
      `)
      .all(safeLimit) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      blockNumber: Number(r.block_number),
      blockId: String(r.block_id),
      periodId: String(r.period_id),
    }));
  }

  public saveTronBlockVerification(params: {
    blockNumber: number;
    fullBlockId: string;
    blockTimestamp: number;
    periodId: string;
    txCount: number;
    txIds: string[];
    matchingStatus: BlockMatchingStatus;
  }): void {
    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(`
          UPDATE blockchain_blocks
          SET block_id = ?,
              block_timestamp = ?,
              tx_count = ?,
              verification_status = ?,
              last_sync_ms = ?
          WHERE block_number = ?
        `)
        .run(
          params.fullBlockId,
          params.blockTimestamp,
          params.txCount,
          params.matchingStatus,
          now,
          params.blockNumber,
        );

      const insertTx = this.db.prepare(`
        INSERT OR IGNORE INTO blockchain_transactions (
          tx_id, block_number, period_id, raw_payload, created_at
        ) VALUES (?, ?, ?, NULL, ?)
      `);

      for (const txId of params.txIds) {
        insertTx.run(txId, params.blockNumber, params.periodId, now);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  public getTrackedTronBlocks(limit: number = 10): TronBlockRecord[] {
    const safeLimit = Math.max(1, Math.min(limit, 50));
    const rows = this.db
      .prepare(`
        SELECT block_number, block_id, block_timestamp, period_id, tx_count, verification_status, last_sync_ms, created_at
        FROM blockchain_blocks
        ORDER BY block_number DESC
        LIMIT ?
      `)
      .all(safeLimit) as Array<Record<string, unknown>>;

    const txStmt = this.db.prepare(`
      SELECT tx_id FROM blockchain_transactions WHERE block_number = ? ORDER BY rowid ASC LIMIT 12
    `);

    return rows.map((r) => {
      const blockNumber = Number(r.block_number);
      const fullBlockId = String(r.block_id);
      const txRows = txStmt.all(blockNumber) as Array<{ tx_id: string }>;
      const rawStatus = String(r.verification_status);
      const matchingStatus: BlockMatchingStatus =
        rawStatus === 'EXACT_FULL_MATCH' ||
        rawStatus === 'PARTIAL_SUFFIX_MATCH' ||
        rawStatus === 'MISMATCH'
          ? rawStatus
          : 'PENDING_TRON_CHECK';

      return {
        blockNumber,
        fullBlockId,
        hashTail: fullBlockId.slice(-10),
        blockTimestamp: Number(r.block_timestamp),
        txCount: Number(r.tx_count),
        sampleTxIds: txRows.map((t) => String(t.tx_id)),
        associatedPeriodId: String(r.period_id),
        matchingStatus,
        lastSyncMs: Number(r.last_sync_ms) > 0 ? Number(r.last_sync_ms) : Number(r.created_at),
      };
    });
  }

  public recordNotificationOnce(params: {
    periodId: string;
    eventType: NotificationEventType;
    title: string;
    subtitle: string;
    predicted: PrimaryClassification | null;
    actual: PrimaryClassification | null;
    actualNumber: number | null;
    verificationStatus: string;
  }): NotificationRecord | null {
    const now = Date.now();
    const payloadJson = JSON.stringify({
      title: params.title,
      subtitle: params.subtitle,
      predicted: params.predicted,
      actual: params.actual,
      actualNumber: params.actualNumber,
      verificationStatus: params.verificationStatus,
    });

    const res = this.db
      .prepare(`
        INSERT OR IGNORE INTO notification_logs (
          period_id, event_type, payload_json, acknowledged, created_at
        ) VALUES (?, ?, ?, 0, ?)
      `)
      .run(params.periodId, params.eventType, payloadJson, now);

    if (Number(res.changes) === 0) {
      return null;
    }

    const id = Number(res.lastInsertRowid);
    return {
      id,
      periodId: params.periodId,
      eventType: params.eventType,
      title: params.title,
      subtitle: params.subtitle,
      predicted: params.predicted,
      actual: params.actual,
      actualNumber: params.actualNumber,
      verificationStatus: params.verificationStatus,
      acknowledged: false,
      createdAtMs: now,
    };
  }

  public getUnacknowledgedNotifications(limit: number = 10): NotificationRecord[] {
    const safeLimit = Math.max(1, Math.min(limit, 50));
    const rows = this.db
      .prepare(`
        SELECT id, period_id, event_type, payload_json, acknowledged, created_at
        FROM notification_logs
        WHERE acknowledged = 0
        ORDER BY id DESC
        LIMIT ?
      `)
      .all(safeLimit) as Array<Record<string, unknown>>;

    return rows.map((r) => {
      const parsed = JSON.parse(String(r.payload_json)) as {
        title: string;
        subtitle: string;
        predicted: PrimaryClassification | null;
        actual: PrimaryClassification | null;
        actualNumber: number | null;
        verificationStatus: string;
      };
      return {
        id: Number(r.id),
        periodId: String(r.period_id),
        eventType: String(r.event_type) as NotificationEventType,
        title: parsed.title,
        subtitle: parsed.subtitle,
        predicted: parsed.predicted,
        actual: parsed.actual,
        actualNumber: parsed.actualNumber,
        verificationStatus: parsed.verificationStatus,
        acknowledged: Number(r.acknowledged) === 1,
        createdAtMs: Number(r.created_at),
      };
    });
  }

  public acknowledgeNotification(id: number): boolean {
    if (!Number.isInteger(id) || id <= 0) return false;
    const res = this.db
      .prepare(`UPDATE notification_logs SET acknowledged = 1 WHERE id = ?`)
      .run(id);
    return Number(res.changes) > 0;
  }

  public close(): void {
    this.db.close();
  }

  private mapResultRow(row: Record<string, unknown>): SettledResultRecord {
    return {
      issueNumber: String(row.issue_number),
      number: Number(row.number),
      classification: row.classification === 'BIG' ? 'BIG' : 'SMALL',
      color: String(row.color),
      premium: String(row.premium),
      sumValue: Number(row.sum_value),
      blockNumber: Number(row.block_number),
      blockId: String(row.block_id),
      blockTimestamp: Number(row.block_timestamp),
      verificationStatus: 'OFFICIAL_SETTLED',
      settledAtMs: Number(row.settled_at),
    };
  }
}
