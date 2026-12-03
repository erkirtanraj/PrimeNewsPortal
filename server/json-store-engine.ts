import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface StoreEnvelope<T> {
  schemaVersion: number;
  revision: number;
  updatedAt: string;
  checksum: string;
  data: T;
}

export interface StoreHealthStatus {
  name: string;
  status: 'ready' | 'recovered' | 'degraded';
  revision: number;
  lastWriteAt: string | null;
  lastWriteError: string | null;
  writeFailureCount: number;
  recoveredFromBackup: string | null;
  backupCount: number;
}

export interface BackupVerificationResult {
  valid: boolean;
  filePath: string;
  revision?: number;
  updatedAt?: string;
  checksumMatched?: boolean;
  error?: string;
}

export class ConcurrencyConflictError extends Error {
  readonly expectedRevision: number;
  readonly actualRevision: number;

  constructor(storeName: string, expectedRevision: number, actualRevision: number) {
    super(
      `Optimistic concurrency conflict on ${storeName}: expected revision ${expectedRevision}, found ${actualRevision}.`
    );
    this.name = 'ConcurrencyConflictError';
    this.expectedRevision = expectedRevision;
    this.actualRevision = actualRevision;
  }
}

export class CorruptedStoreError extends Error {
  readonly quarantinePath: string | null;

  constructor(message: string, quarantinePath: string | null) {
    super(message);
    this.name = 'CorruptedStoreError';
    this.quarantinePath = quarantinePath;
  }
}

export interface JsonStoreEngineOptions<T> {
  storeName: string;
  filename: string;
  dataDir: string;
  schemaVersion: number;
  maxBackups?: number;
  lockTimeoutMs?: number;
  lockStaleMs?: number;
  backupMinIntervalMs?: number;
  validateData: (raw: unknown) => raw is T;
}

const DEFAULT_MAX_BACKUPS = 10;
const DEFAULT_LOCK_TIMEOUT_MS = 5_000;
const DEFAULT_LOCK_STALE_MS = 15_000;
const DEFAULT_BACKUP_MIN_INTERVAL_MS = 5 * 60_000;

export function resolvePathInsideDir(baseDir: string, ...segments: string[]): string {
  const absBase = path.resolve(baseDir);
  const resolved = path.resolve(absBase, ...segments);
  if (resolved !== absBase && !resolved.startsWith(absBase + path.sep)) {
    throw new Error(`Resolved path escapes base directory: ${segments.join('/')}`);
  }
  return resolved;
}

export function computeCanonicalChecksum(payload: unknown): string {
  const json = JSON.stringify(payload);
  return crypto.createHash('sha256').update(json).digest('hex');
}

function sleepSync(ms: number): void {
  const arr = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(arr, 0, 0, Math.max(1, ms));
}

function isEnvelope<T>(parsed: unknown): parsed is StoreEnvelope<T> {
  if (!parsed || typeof parsed !== 'object') return false;
  const rec = parsed as Record<string, unknown>;
  return (
    typeof rec.schemaVersion === 'number' &&
    typeof rec.revision === 'number' &&
    typeof rec.updatedAt === 'string' &&
    typeof rec.checksum === 'string' &&
    'data' in rec
  );
}

/**
 * Durable single-host JSON persistence engine with:
 * - OS-atomic lockfile (O_CREAT | O_EXCL) with stale lock recovery
 * - Serialized per-store async write queue
 * - Versioned optimistic concurrency control (revision + SHA-256 checksum)
 * - Atomic temp-file + fsync + rename writes
 * - Non-destructive corruption quarantine & automatic recovery from verified backups
 * - Bounded backup rotation & restore verification
 */
export class JsonStoreEngine<T> {
  private readonly storeName: string;
  private readonly filename: string;
  private readonly dataDir: string;
  private readonly storePath: string;
  private readonly lockPath: string;
  private readonly backupsDir: string;
  private readonly recoveryDir: string;
  private readonly schemaVersion: number;
  private readonly maxBackups: number;
  private readonly lockTimeoutMs: number;
  private readonly lockStaleMs: number;
  private readonly backupMinIntervalMs: number;
  private readonly validateData: (raw: unknown) => raw is T;

  private revision = 0;
  private lastWriteAt: string | null = null;
  private lastWriteError: string | null = null;
  private writeFailureCount = 0;
  private recoveredFromBackup: string | null = null;
  private lastAutoBackupMs = 0;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(options: JsonStoreEngineOptions<T>) {
    this.storeName = options.storeName;
    this.filename = options.filename;
    this.dataDir = path.resolve(options.dataDir);
    this.storePath = resolvePathInsideDir(this.dataDir, this.filename);
    this.lockPath = resolvePathInsideDir(this.dataDir, 'locks', `${this.storeName}.lock`);
    this.backupsDir = resolvePathInsideDir(this.dataDir, 'backups', this.storeName);
    this.recoveryDir = resolvePathInsideDir(this.dataDir, 'recovery');
    this.schemaVersion = options.schemaVersion;
    this.maxBackups = Math.max(2, options.maxBackups ?? DEFAULT_MAX_BACKUPS);
    this.lockTimeoutMs = options.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS;
    this.lockStaleMs = options.lockStaleMs ?? DEFAULT_LOCK_STALE_MS;
    this.backupMinIntervalMs = options.backupMinIntervalMs ?? DEFAULT_BACKUP_MIN_INTERVAL_MS;
    this.validateData = options.validateData;
  }

  getRevision(): number {
    return this.revision;
  }

  getStorePath(): string {
    return this.storePath;
  }

  getBackupsDir(): string {
    return this.backupsDir;
  }

  getRecoveryDir(): string {
    return this.recoveryDir;
  }

  getHealth(): StoreHealthStatus {
    return {
      name: this.storeName,
      status: this.lastWriteError ? 'degraded' : this.recoveredFromBackup ? 'recovered' : 'ready',
      revision: this.revision,
      lastWriteAt: this.lastWriteAt,
      lastWriteError: this.lastWriteError,
      writeFailureCount: this.writeFailureCount,
      recoveredFromBackup: this.recoveredFromBackup,
      backupCount: this.listBackups().length,
    };
  }

  private ensureDirs(): void {
    fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o750 });
    fs.mkdirSync(path.dirname(this.lockPath), { recursive: true, mode: 0o750 });
    fs.mkdirSync(this.backupsDir, { recursive: true, mode: 0o750 });
    fs.mkdirSync(this.recoveryDir, { recursive: true, mode: 0o750 });
  }

  /**
   * Acquires an OS-level exclusive lockfile (O_CREAT | O_EXCL) synchronously.
   * Detects and clears expired stale locks left by crashed processes.
   */
  withFileLockSync<R>(fn: () => R): R {
    this.ensureDirs();
    const lockId = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const deadline = Date.now() + this.lockTimeoutMs;
    let acquired = false;
    let attempt = 0;

    while (!acquired) {
      try {
        const fd = fs.openSync(this.lockPath, 'wx', 0o600);
        try {
          const payload = JSON.stringify({
            lockId,
            pid: process.pid,
            storeName: this.storeName,
            acquiredAt: Date.now(),
            expiresAt: Date.now() + this.lockStaleMs,
          });
          fs.writeFileSync(fd, payload, 'utf8');
        } finally {
          fs.closeSync(fd);
        }
        acquired = true;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== 'EEXIST') {
          throw err;
        }
        // Check if existing lock is stale
        try {
          const raw = fs.readFileSync(this.lockPath, 'utf8');
          const info = JSON.parse(raw) as { expiresAt?: number; acquiredAt?: number };
          const expiresAt = typeof info.expiresAt === 'number' ? info.expiresAt : (info.acquiredAt || 0) + this.lockStaleMs;
          if (expiresAt < Date.now()) {
            fs.unlinkSync(this.lockPath);
            continue;
          }
        } catch {
          // If lockfile is malformed/empty and older than stale threshold, remove it
          try {
            const stat = fs.statSync(this.lockPath);
            if (Date.now() - stat.mtimeMs > this.lockStaleMs) {
              fs.unlinkSync(this.lockPath);
              continue;
            }
          } catch {
            // Lock already disappeared
            continue;
          }
        }

        if (Date.now() >= deadline) {
          throw new Error(`Timed out acquiring file lock for ${this.storeName} after ${this.lockTimeoutMs}ms.`);
        }
        attempt += 1;
        sleepSync(Math.min(50, 5 + attempt * 5));
      }
    }

    try {
      return fn();
    } finally {
      try {
        const raw = fs.readFileSync(this.lockPath, 'utf8');
        const info = JSON.parse(raw) as { lockId?: string };
        if (info.lockId === lockId) {
          fs.unlinkSync(this.lockPath);
        }
      } catch {
        // Already removed or unreadable
      }
    }
  }

  private parseAndVerifyRaw(raw: string): { data: T; revision: number; updatedAt: string; legacy: boolean } {
    const parsed: unknown = JSON.parse(raw);

    if (isEnvelope<T>(parsed)) {
      const expectedChecksum = computeCanonicalChecksum(parsed.data);
      if (parsed.checksum !== expectedChecksum) {
        throw new Error(
          `Integrity checksum mismatch on ${this.storeName} (expected ${expectedChecksum.slice(0, 12)}, got ${parsed.checksum.slice(0, 12)}).`
        );
      }
      if (!this.validateData(parsed.data)) {
        throw new Error(`Schema validation failed for enveloped ${this.storeName} payload.`);
      }
      return {
        data: parsed.data,
        revision: parsed.revision,
        updatedAt: parsed.updatedAt,
        legacy: false,
      };
    }

    // Legacy unwrapped JSON format (pre-hardening)
    if (!this.validateData(parsed)) {
      throw new Error(`Schema validation failed for legacy ${this.storeName} payload.`);
    }
    const rec = parsed as Record<string, unknown>;
    return {
      data: parsed,
      revision: typeof rec.version === 'number' && Number.isFinite(rec.version) ? rec.version : 1,
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date().toISOString(),
      legacy: true,
    };
  }

  private writeEnvelopeAtomicUnlocked(data: T, nextRevision: number): StoreEnvelope<T> {
    this.ensureDirs();
    const updatedAt = new Date().toISOString();
    const envelope: StoreEnvelope<T> = {
      schemaVersion: this.schemaVersion,
      revision: nextRevision,
      updatedAt,
      checksum: computeCanonicalChecksum(data),
      data,
    };
    const serialized = JSON.stringify(envelope, null, 2);
    const nonce = crypto.randomBytes(6).toString('hex');
    const tmpPath = resolvePathInsideDir(
      this.dataDir,
      `${this.filename}.${process.pid}.${Date.now()}.${nonce}.tmp`
    );

    let fd: number | null = null;
    try {
      fd = fs.openSync(tmpPath, 'w', 0o600);
      fs.writeFileSync(fd, serialized, 'utf8');
      fs.fsyncSync(fd);
      fs.closeSync(fd);
      fd = null;
      fs.renameSync(tmpPath, this.storePath);
      this.revision = nextRevision;
      this.lastWriteAt = updatedAt;
      this.lastWriteError = null;
      return envelope;
    } catch (err) {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // ignore
        }
      }
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore
      }
      this.writeFailureCount += 1;
      this.lastWriteError = err instanceof Error ? err.message : String(err);
      throw err;
    }
  }

  /**
   * Copies the current raw file into DATA_DIR/recovery before any migration, repair, or restore.
   */
  quarantineCurrentFile(reason: string): string | null {
    if (!fs.existsSync(this.storePath)) return null;
    this.ensureDirs();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safeReason = reason.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 32);
    const dest = resolvePathInsideDir(
      this.recoveryDir,
      `${this.storeName}-${safeReason}-${stamp}-${crypto.randomBytes(3).toString('hex')}.json`
    );
    fs.copyFileSync(this.storePath, dest);
    try {
      fs.chmodSync(dest, 0o600);
    } catch {
      // ignore chmod failure on non-POSIX filesystems
    }
    return dest;
  }

  listBackups(): string[] {
    if (!fs.existsSync(this.backupsDir)) return [];
    return fs
      .readdirSync(this.backupsDir)
      .filter((name) => name.startsWith(`${this.storeName}-backup-`) && name.endsWith('.json'))
      .sort()
      .reverse()
      .map((name) => resolvePathInsideDir(this.backupsDir, name));
  }

  verifyBackupFile(backupPath: string): BackupVerificationResult {
    const absPath = path.resolve(backupPath);
    try {
      if (!fs.existsSync(absPath)) {
        return { valid: false, filePath: absPath, error: 'Backup file does not exist.' };
      }
      const raw = fs.readFileSync(absPath, 'utf8');
      const parsed = this.parseAndVerifyRaw(raw);
      return {
        valid: true,
        filePath: absPath,
        revision: parsed.revision,
        updatedAt: parsed.updatedAt,
        checksumMatched: !parsed.legacy,
      };
    } catch (err) {
      return {
        valid: false,
        filePath: absPath,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  createBackupSnapshot(data: T, label?: string): string {
    return this.withFileLockSync(() => {
      this.ensureDirs();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const suffix = label ? `-${label.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}` : '';
      const filename = `${this.storeName}-backup-${stamp}-${crypto.randomBytes(3).toString('hex')}${suffix}.json`;
      const backupPath = resolvePathInsideDir(this.backupsDir, filename);
      const envelope: StoreEnvelope<T> = {
        schemaVersion: this.schemaVersion,
        revision: Math.max(1, this.revision),
        updatedAt: new Date().toISOString(),
        checksum: computeCanonicalChecksum(data),
        data,
      };
      const tmpPath = `${backupPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(envelope, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, backupPath);
      this.lastAutoBackupMs = Date.now();
      this.pruneBackupsUnlocked();
      return backupPath;
    });
  }

  private pruneBackupsUnlocked(): void {
    const all = this.listBackups();
    if (all.length <= this.maxBackups) return;
    for (const stalePath of all.slice(this.maxBackups)) {
      try {
        fs.unlinkSync(stalePath);
      } catch {
        // ignore prune errors
      }
    }
  }

  /**
   * Restores the store from a verified backup file.
   * Always creates a pre-restore recovery snapshot first, verifies target backup integrity,
   * writes atomically, and re-verifies the restored file on disk.
   */
  restoreFromBackup(backupPath: string): { data: T; revision: number; preRestoreBackup: string | null } {
    return this.withFileLockSync(() => {
      const verification = this.verifyBackupFile(backupPath);
      if (!verification.valid) {
        throw new Error(`Backup verification failed before restore: ${verification.error}`);
      }
      const raw = fs.readFileSync(verification.filePath, 'utf8');
      const parsed = this.parseAndVerifyRaw(raw);
      const preRestoreBackup = this.quarantineCurrentFile('pre-restore');
      const nextRev = Math.max(this.revision, parsed.revision) + 1;
      this.writeEnvelopeAtomicUnlocked(parsed.data, nextRev);
      // Verify restored file on disk
      const postCheck = this.verifyBackupFile(this.storePath);
      if (!postCheck.valid) {
        throw new Error(`Post-restore integrity verification failed: ${postCheck.error}`);
      }
      return { data: parsed.data, revision: nextRev, preRestoreBackup };
    });
  }

  /**
   * Loads and validates the store at startup.
   * - If the file does not exist yet: seeds initial data and creates an initial baseline backup.
   * - If legacy unwrapped JSON is found: creates a recovery backup first, then upgrades to enveloped format.
   * - If JSON parsing, checksum, or schema validation fails: NEVER silently resets production data.
   *   Quarantines the corrupted file into DATA_DIR/recovery/, attempts recovery from the newest
   *   verified backup in DATA_DIR/backups/, or throws CorruptedStoreError if no valid backup exists.
   */
  loadOrInitialize(createInitialData: () => T): {
    data: T;
    loadedFromDisk: boolean;
    recoveredFromBackup: string | null;
    migratedLegacy: boolean;
    revision: number;
  } {
    return this.withFileLockSync(() => {
      this.ensureDirs();
      if (!fs.existsSync(this.storePath)) {
        const seeded = createInitialData();
        this.writeEnvelopeAtomicUnlocked(seeded, 1);
        this.writeBackupUnlocked(seeded, 'initial');
        return {
          data: seeded,
          loadedFromDisk: false,
          recoveredFromBackup: null,
          migratedLegacy: false,
          revision: 1,
        };
      }

      try {
        const raw = fs.readFileSync(this.storePath, 'utf8');
        const parsed = this.parseAndVerifyRaw(raw);
        this.revision = parsed.revision;
        this.lastWriteAt = parsed.updatedAt;
        this.recoveredFromBackup = null;

        if (parsed.legacy) {
          this.quarantineCurrentFile('pre-envelope-migration');
          const nextRev = Math.max(1, parsed.revision);
          this.writeEnvelopeAtomicUnlocked(parsed.data, nextRev);
          this.writeBackupUnlocked(parsed.data, 'migrated');
          return {
            data: parsed.data,
            loadedFromDisk: true,
            recoveredFromBackup: null,
            migratedLegacy: true,
            revision: nextRev,
          };
        }

        // Ensure at least one verified backup exists on startup
        if (this.listBackups().length === 0) {
          this.writeBackupUnlocked(parsed.data, 'startup');
        }

        return {
          data: parsed.data,
          loadedFromDisk: true,
          recoveredFromBackup: null,
          migratedLegacy: false,
          revision: parsed.revision,
        };
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        const quarantinePath = this.quarantineCurrentFile('corrupted');

        // Attempt automatic recovery from newest verified backup
        for (const candidate of this.listBackups()) {
          const check = this.verifyBackupFile(candidate);
          if (check.valid) {
            const backupRaw = fs.readFileSync(candidate, 'utf8');
            const parsed = this.parseAndVerifyRaw(backupRaw);
            const nextRev = Math.max(1, parsed.revision) + 1;
            this.writeEnvelopeAtomicUnlocked(parsed.data, nextRev);
            this.recoveredFromBackup = path.basename(candidate);
            return {
              data: parsed.data,
              loadedFromDisk: true,
              recoveredFromBackup: candidate,
              migratedLegacy: false,
              revision: nextRev,
            };
          }
        }

        // Refuse to silently wipe production data when no valid backup exists
        throw new CorruptedStoreError(
          `Corrupted ${this.storeName} store (${reason}). Original file quarantined at ${quarantinePath || this.storePath}. No valid backup was available for automatic recovery.`,
          quarantinePath
        );
      }
    });
  }

  private writeBackupUnlocked(data: T, label: string): string {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${this.storeName}-backup-${stamp}-${crypto.randomBytes(3).toString('hex')}-${label}.json`;
    const backupPath = resolvePathInsideDir(this.backupsDir, filename);
    const envelope: StoreEnvelope<T> = {
      schemaVersion: this.schemaVersion,
      revision: Math.max(1, this.revision),
      updatedAt: new Date().toISOString(),
      checksum: computeCanonicalChecksum(data),
      data,
    };
    const tmpPath = `${backupPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(envelope, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, backupPath);
    this.lastAutoBackupMs = Date.now();
    this.pruneBackupsUnlocked();
    return backupPath;
  }

  /**
   * Reads the current revision from disk inside an already-acquired lock to detect external writes.
   */
  private readDiskRevisionUnlocked(): number {
    if (!fs.existsSync(this.storePath)) return 0;
    try {
      const raw = fs.readFileSync(this.storePath, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (isEnvelope<T>(parsed)) return parsed.revision;
      const rec = parsed as Record<string, unknown>;
      return typeof rec.version === 'number' ? rec.version : 1;
    } catch {
      return this.revision;
    }
  }

  /**
   * Synchronous locked atomic save with optimistic concurrency verification.
   */
  saveSync(data: T, options: { expectedRevision?: number; forceBackup?: boolean } = {}): number {
    return this.withFileLockSync(() => {
      const diskRevision = this.readDiskRevisionUnlocked();
      if (
        options.expectedRevision !== undefined &&
        diskRevision !== 0 &&
        diskRevision !== options.expectedRevision
      ) {
        throw new ConcurrencyConflictError(this.storeName, options.expectedRevision, diskRevision);
      }
      const nextRev = Math.max(this.revision, diskRevision) + 1;
      this.writeEnvelopeAtomicUnlocked(data, nextRev);
      if (options.forceBackup || Date.now() - this.lastAutoBackupMs >= this.backupMinIntervalMs) {
        this.writeBackupUnlocked(data, 'auto');
      }
      return nextRev;
    });
  }

  /**
   * Serialized asynchronous write queue. Guarantees strict FIFO ordering of concurrent
   * saves inside the Node.js process while acquiring the OS file lock per commit.
   */
  enqueueWrite(
    getSnapshot: () => T,
    options: { expectedRevision?: number; forceBackup?: boolean } = {}
  ): Promise<number> {
    let resultRevision = this.revision;
    const run = async (): Promise<void> => {
      const snapshot = getSnapshot();
      resultRevision = this.saveSync(snapshot, options);
    };
    const next = this.writeChain.then(run, run);
    // Keep the chain alive even if one write fails so subsequent writes can still report/recover
    this.writeChain = next.catch(() => undefined);
    return next.then(() => resultRevision);
  }

  /**
   * Serialized read-modify-write transaction.
   * Ensures concurrent mutations on the same store execute atomically one-by-one.
   */
  transact<R>(mutator: (currentRevision: number) => { result: R; snapshot: T; forceBackup?: boolean }): Promise<R> {
    let output!: R;
    const run = async (): Promise<void> => {
      const { result, snapshot, forceBackup } = mutator(this.revision);
      this.saveSync(snapshot, { forceBackup });
      output = result;
    };
    const next = this.writeChain.then(run, run);
    this.writeChain = next.catch(() => undefined);
    return next.then(() => output);
  }

  /**
   * Waits for all queued writes to flush to disk (used during graceful shutdown).
   */
  async flush(): Promise<void> {
    await this.writeChain;
  }
}
