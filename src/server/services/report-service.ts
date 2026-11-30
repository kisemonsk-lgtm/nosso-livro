import { authenticateEdit, resolvePublicAlbum } from '../auth';
import type { ReportReason, ReportRecord, ReportStatus } from '../domain';
import { ConflictError, NotFoundError, ValidationError } from '../errors';
import type { Store } from '../store';

export interface ReportServiceDeps {
  store: Store;
  secret: string;
  now?: () => Date;
}

export interface ReportSubmission {
  reason: ReportReason;
  details?: string | null;
}

export interface ReportResolution {
  status: Exclude<ReportStatus, 'OPEN'>;
  resolutionNote?: string | null;
}

export interface ReportView {
  id: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ReportList {
  albumId: string;
  total: number;
  open: number;
  reviewing: number;
  actioned: number;
  dismissed: number;
  reports: ReportView[];
}

const TERMINAL: ReportStatus[] = ['ACTIONED', 'DISMISSED'];

function view(report: ReportRecord): ReportView {
  return {
    id: report.id,
    reason: report.reason,
    details: report.details,
    status: report.status,
    resolutionNote: report.resolutionNote,
    createdAt: report.createdAt.toISOString(),
    resolvedAt: report.resolvedAt?.toISOString() ?? null,
  };
}

function assertTransition(current: ReportStatus, next: ReportStatus): void {
  if (current === next) return;

  if (TERMINAL.includes(current)) {
    throw new ConflictError(
      'report_already_resolved',
      'Esta denúncia já foi encerrada. Reabra apenas com uma nova denúncia.',
    );
  }

  if (next === 'REVIEWING' && current !== 'OPEN') {
    throw new ConflictError('invalid_report_transition', 'Transição de denúncia inválida.');
  }
}

/**
 * Denúncia de conteúdo público. Quem recebeu o link pode apontar um problema
 * sem criar conta; o criador vê a fila no painel de revisão e decide entre
 * arquivar ou despublicar. Nunca guardamos nome, e-mail ou IP de quem denuncia.
 */
export class ReportService {
  private readonly store: Store;
  private readonly secret: string;
  private readonly now: () => Date;

  constructor(deps: ReportServiceDeps) {
    this.store = deps.store;
    this.secret = deps.secret;
    this.now = deps.now ?? (() => new Date());
  }

  async submit(token: string | null, input: ReportSubmission): Promise<ReportView> {
    const album = await resolvePublicAlbum(this.store, token, this.secret, this.now());
    const details = input.details?.trim() || null;

    if (details && details.length > 2000) {
      throw new ValidationError({
        details: 'Descreva o problema em até 2.000 caracteres.',
      });
    }

    const report = await this.store.createReport({
      albumId: album.id,
      reason: input.reason,
      details,
    });

    await this.store.appendAudit({
      actorType: 'ANONYMOUS',
      albumId: album.id,
      action: 'report.create',
      entityType: 'Report',
      entityId: report.id,
      metadata: { reason: report.reason },
    });

    return view(report);
  }

  async list(albumId: string, token: string | null): Promise<ReportList> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    const reports = await this.store.listReports(album.id);

    return {
      albumId: album.id,
      total: reports.length,
      open: reports.filter((report) => report.status === 'OPEN').length,
      reviewing: reports.filter((report) => report.status === 'REVIEWING').length,
      actioned: reports.filter((report) => report.status === 'ACTIONED').length,
      dismissed: reports.filter((report) => report.status === 'DISMISSED').length,
      reports: reports.map(view),
    };
  }

  async resolve(
    albumId: string,
    token: string | null,
    reportId: string,
    input: ReportResolution,
  ): Promise<ReportView> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    const report = await this.store.findReport(album.id, reportId);
    if (!report) throw new NotFoundError();

    const note = input.resolutionNote?.trim() || null;
    if (note && note.length > 1000) {
      throw new ValidationError({
        resolutionNote: 'A providência deve ter no máximo 1.000 caracteres.',
      });
    }

    assertTransition(report.status, input.status);

    if (report.status === input.status) return view(report);

    const resolved = TERMINAL.includes(input.status);
    const updated = await this.store.updateReport(album.id, report.id, {
      status: input.status,
      resolutionNote: note ?? report.resolutionNote,
      resolvedAt: resolved ? this.now() : null,
    });

    if (!updated) throw new NotFoundError();

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'report.update',
      entityType: 'Report',
      entityId: report.id,
      metadata: { from: report.status, to: input.status, reason: report.reason },
    });

    return view(updated);
  }
}
