import { authenticateEdit } from '../auth';
import type { AlbumStatus, JsonObject, ReportStatus } from '../domain';
import type { Store } from '../store';
import type { RetentionConfig } from './retention-service';

export interface ObservabilityServiceDeps {
  store: Store;
  secret: string;
  retention: RetentionConfig;
  maintenanceEnabled: boolean;
  now?: () => Date;
  startedAt?: Date;
}

export interface AuditView {
  id: string;
  actorType: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: JsonObject;
  createdAt: string;
}

export interface ObservabilitySnapshot {
  service: 'nosso-livro';
  generatedAt: string;
  uptimeSeconds: number;
  environment: string;
  maintenanceEnabled: boolean;
  retention: RetentionConfig;
  albums: { total: number; byStatus: Record<AlbumStatus, number> };
  reports: { total: number; byStatus: Record<ReportStatus, number> };
  audit: { entries: number; latestAt: string | null };
}

function auditView(entry: {
  id: string;
  actorType: string;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: JsonObject;
  createdAt: Date;
}): AuditView {
  return {
    id: entry.id,
    actorType: entry.actorType,
    actorId: entry.actorId ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    metadata: entry.metadata ?? {},
    createdAt: entry.createdAt.toISOString(),
  };
}

/**
 * Observabilidade mínima sem dependência externa: um retrato JSON dos estados
 * do domínio e da auditoria recente. Em produção, o mesmo retrato pode ser
 * raspado por um agente e comparado com os alertas do runbook.
 */
export class ObservabilityService {
  private readonly store: Store;
  private readonly secret: string;
  private readonly retention: RetentionConfig;
  private readonly maintenanceEnabled: boolean;
  private readonly now: () => Date;
  private readonly startedAt: Date;

  constructor(deps: ObservabilityServiceDeps) {
    this.store = deps.store;
    this.secret = deps.secret;
    this.retention = deps.retention;
    this.maintenanceEnabled = deps.maintenanceEnabled;
    this.now = deps.now ?? (() => new Date());
    this.startedAt = deps.startedAt ?? this.now();
  }

  async snapshot(): Promise<ObservabilitySnapshot> {
    const now = this.now();
    const [stats, latest] = await Promise.all([
      this.store.trustStats(),
      this.store.listAudit({ limit: 1 }),
    ]);

    const albumsTotal = Object.values(stats.albums).reduce((total, count) => total + count, 0);
    const reportsTotal = Object.values(stats.reports).reduce((total, count) => total + count, 0);

    return {
      service: 'nosso-livro',
      generatedAt: now.toISOString(),
      uptimeSeconds: Math.max(0, Math.floor((now.getTime() - this.startedAt.getTime()) / 1000)),
      environment: process.env.NODE_ENV ?? 'test',
      maintenanceEnabled: this.maintenanceEnabled,
      retention: this.retention,
      albums: { total: albumsTotal, byStatus: stats.albums },
      reports: { total: reportsTotal, byStatus: stats.reports },
      audit: {
        entries: stats.auditEntries,
        latestAt: latest[0]?.createdAt.toISOString() ?? null,
      },
    };
  }

  async overview(limit = 20): Promise<{ snapshot: ObservabilitySnapshot; audit: AuditView[] }> {
    const [snapshot, audit] = await Promise.all([this.snapshot(), this.store.listAudit({ limit })]);

    return { snapshot, audit: audit.map(auditView) };
  }

  async albumAudit(
    albumId: string,
    token: string | null,
    limit = 50,
  ): Promise<{ albumId: string; audit: AuditView[] }> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    const audit = await this.store.listAudit({ albumId: album.id, limit });

    return { albumId: album.id, audit: audit.map(auditView) };
  }
}
