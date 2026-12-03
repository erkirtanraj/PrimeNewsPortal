import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolvePathInsideDir } from './json-store-engine.ts';

export interface SchedulerJobRunLog {
  runId: string;
  trigger: 'interval' | 'cron' | 'request' | 'manual';
  pid: number;
  startedAt: string;
  finishedAt: string;
  status: 'succeeded' | 'skipped_locked' | 'failed';
  publishedArticleIds: string[];
  campaignsUpdated: boolean;
  attempts: number;
  error?: string;
}

export interface PersistentSchedulerState {
  version: number;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  recentRuns: SchedulerJobRunLog[];
}

export interface SchedulerExecutionResult {
  runId: string;
  lockedByAnotherWorker: boolean;
  publishedArticlesCount: number;
  publishedArticleIds: string[];
  campaignsUpdated: boolean;
  attempts: number;
  error?: string;
}

const MAX_RECENT_RUNS = 100;
const DEFAULT_LOCK_TTL_MS = 30_000;

export class PersistentSchedulerLock {
  private readonly dataDir: string;
  private readonly lockPath: string;
  private readonly statePath: string;
  private readonly lockTtlMs: number;
  private readonly maxRetries: number;

  constructor(options: { dataDir: string; lockTtlMs?: number; maxRetries?: number }) {
    this.dataDir = path.resolve(options.dataDir);
    this.lockPath = resolvePathInsideDir(this.dataDir, 'locks', 'scheduler-publish.lock');
    this.statePath = resolvePathInsideDir(this.dataDir, 'scheduler-state.json');
    this.lockTtlMs = options.lockTtlMs ?? DEFAULT_LOCK_TTL_MS;
    this.maxRetries = Math.max(1, options.maxRetries ?? 3);
  }

  private ensureDirs(): void {
    fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o750 });
    fs.mkdirSync(path.dirname(this.lockPath), { recursive: true, mode: 0o750 });
  }

  readState(): PersistentSchedulerState {
    try {
      if (!fs.existsSync(this.statePath)) {
        return {
          version: 1,
          lastRunAt: null,
          lastSuccessAt: null,
          lastError: null,
          consecutiveFailures: 0,
          recentRuns: [],
        };
      }
      const parsed = JSON.parse(fs.readFileSync(this.statePath, 'utf8')) as Partial<PersistentSchedulerState>;
      return {
        version: typeof parsed.version === 'number' ? parsed.version : 1,
        lastRunAt: typeof parsed.lastRunAt === 'string' ? parsed.lastRunAt : null,
        lastSuccessAt: typeof parsed.lastSuccessAt === 'string' ? parsed.lastSuccessAt : null,
        lastError: typeof parsed.lastError === 'string' ? parsed.lastError : null,
        consecutiveFailures: typeof parsed.consecutiveFailures === 'number' ? parsed.consecutiveFailures : 0,
        recentRuns: Array.isArray(parsed.recentRuns) ? parsed.recentRuns.slice(0, MAX_RECENT_RUNS) : [],
      };
    } catch {
      return {
        version: 1,
        lastRunAt: null,
        lastSuccessAt: null,
        lastError: 'Scheduler state file was unreadable and reinitialized.',
        consecutiveFailures: 0,
        recentRuns: [],
      };
    }
  }

  private writeState(state: PersistentSchedulerState): void {
    this.ensureDirs();
    const tmpPath = resolvePathInsideDir(
      this.dataDir,
      `scheduler-state.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`
    );
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, this.statePath);
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore
      }
      throw err;
    }
  }

  private tryAcquireLock(runId: string): boolean {
    this.ensureDirs();
    const now = Date.now();
    const payload = JSON.stringify({
      runId,
      pid: process.pid,
      hostname: os.hostname(),
      acquiredAt: now,
      expiresAt: now + this.lockTtlMs,
    });

    for (let pass = 0; pass < 2; pass += 1) {
      try {
        const fd = fs.openSync(this.lockPath, 'wx', 0o600);
        try {
          fs.writeFileSync(fd, payload, 'utf8');
        } finally {
          fs.closeSync(fd);
        }
        return true;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== 'EEXIST') throw err;

        // Inspect existing lock for expiry (stale crashed worker recovery)
        try {
          const existing = JSON.parse(fs.readFileSync(this.lockPath, 'utf8')) as {
            expiresAt?: number;
            acquiredAt?: number;
          };
          const expiresAt =
            typeof existing.expiresAt === 'number'
              ? existing.expiresAt
              : (existing.acquiredAt || 0) + this.lockTtlMs;
          if (expiresAt < Date.now()) {
            fs.unlinkSync(this.lockPath);
            continue;
          }
          return false;
        } catch {
          try {
            const stat = fs.statSync(this.lockPath);
            if (Date.now() - stat.mtimeMs > this.lockTtlMs) {
              fs.unlinkSync(this.lockPath);
              continue;
            }
          } catch {
            continue;
          }
          return false;
        }
      }
    }
    return false;
  }

  private releaseLock(runId: string): void {
    try {
      const raw = fs.readFileSync(this.lockPath, 'utf8');
      const info = JSON.parse(raw) as { runId?: string };
      if (info.runId === runId) {
        fs.unlinkSync(this.lockPath);
      }
    } catch {
      // Lock already cleaned up
    }
  }

  /**
   * Executes the scheduled publication job under an OS-atomic persistent lock.
   * Only one worker across processes can claim and execute a run at a time.
   * Includes bounded retries on transient failure and persistent job execution logging.
   */
  runExclusive(
    trigger: SchedulerJobRunLog['trigger'],
    jobFn: () => { publishedArticleIds: string[]; campaignsUpdated: boolean },
    options: { logNoOp?: boolean } = {}
  ): SchedulerExecutionResult {
    const runId = `sched-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const startedAt = new Date().toISOString();

    if (!this.tryAcquireLock(runId)) {
      return {
        runId,
        lockedByAnotherWorker: true,
        publishedArticlesCount: 0,
        publishedArticleIds: [],
        campaignsUpdated: false,
        attempts: 0,
      };
    }

    let attempts = 0;
    let lastError: string | undefined;

    try {
      while (attempts < this.maxRetries) {
        attempts += 1;
        try {
          const outcome = jobFn();
          const finishedAt = new Date().toISOString();
          const shouldRecord =
            options.logNoOp ||
            trigger === 'cron' ||
            outcome.publishedArticleIds.length > 0 ||
            outcome.campaignsUpdated;

          if (shouldRecord) {
            const state = this.readState();
            state.lastRunAt = finishedAt;
            state.lastSuccessAt = finishedAt;
            state.lastError = null;
            state.consecutiveFailures = 0;
            state.recentRuns.unshift({
              runId,
              trigger,
              pid: process.pid,
              startedAt,
              finishedAt,
              status: 'succeeded',
              publishedArticleIds: outcome.publishedArticleIds,
              campaignsUpdated: outcome.campaignsUpdated,
              attempts,
            });
            state.recentRuns = state.recentRuns.slice(0, MAX_RECENT_RUNS);
            this.writeState(state);
          }

          return {
            runId,
            lockedByAnotherWorker: false,
            publishedArticlesCount: outcome.publishedArticleIds.length,
            publishedArticleIds: outcome.publishedArticleIds,
            campaignsUpdated: outcome.campaignsUpdated,
            attempts,
          };
        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err);
        }
      }

      // All retries exhausted: persist failure state without crashing process
      const finishedAt = new Date().toISOString();
      const state = this.readState();
      state.lastRunAt = finishedAt;
      state.lastError = lastError || 'Unknown scheduler error';
      state.consecutiveFailures += 1;
      state.recentRuns.unshift({
        runId,
        trigger,
        pid: process.pid,
        startedAt,
        finishedAt,
        status: 'failed',
        publishedArticleIds: [],
        campaignsUpdated: false,
        attempts,
        error: state.lastError,
      });
      state.recentRuns = state.recentRuns.slice(0, MAX_RECENT_RUNS);
      try {
        this.writeState(state);
      } catch {
        // ignore secondary logging failure
      }

      return {
        runId,
        lockedByAnotherWorker: false,
        publishedArticlesCount: 0,
        publishedArticleIds: [],
        campaignsUpdated: false,
        attempts,
        error: lastError,
      };
    } finally {
      this.releaseLock(runId);
    }
  }
}
