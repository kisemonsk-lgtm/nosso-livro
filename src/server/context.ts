import { getServerEnv } from '@/lib/env';
import { prisma } from '@/lib/db';
import { redis } from '@/lib/redis';
import type { AlbumRecord } from './domain';
import {
  MemoryIdempotencyStore,
  RedisIdempotencyStore,
  ResilientIdempotencyStore,
  type IdempotencyStore,
} from './idempotency';
import { ResilientRateLimiter, RedisRateLimiter, type RateLimiter } from './rate-limit';
import { MediaQueue } from './media/queue';
import { S3Storage, type StorageAdapter } from './media/storage';
import { MediaWorker } from './media/worker';
import { AlbumService } from './services/album-service';
import { BookService } from './services/book-service';
import { ContentService } from './services/content-service';
import { DraftService } from './services/draft-service';
import { ExportService } from './services/export-service';
import { MediaService } from './services/media-service';
import { MusicService } from './services/music-service';
import { ObservabilityService } from './services/observability-service';
import { PublicationService } from './services/publication-service';
import { ReportService } from './services/report-service';
import { RetentionService } from './services/retention-service';
import { RetrospectiveService } from './services/retrospective-service';
import { WizardService } from './services/wizard-service';
import { WritingService } from './services/writing-service';
import { PrismaStore } from './store-prisma';
import type { Store } from './store';
import { createLlmProvider } from './writing/provider';

let storeSingleton: Store | null = null;
let limiterSingleton: RateLimiter | null = null;
let idempotencySingleton: IdempotencyStore | null = null;
let storageSingleton: StorageAdapter | null = null;
let mediaSingleton: MediaService | null = null;
let bookSingleton: BookService | null = null;
let musicSingleton: MusicService | null = null;
let retrospectiveSingleton: RetrospectiveService | null = null;
let writingSingleton: WritingService | null = null;
let wizardSingleton: WizardService | null = null;
let publicationSingleton: PublicationService | null = null;
let exportSingleton: ExportService | null = null;
let reportSingleton: ReportService | null = null;
let retentionSingleton: RetentionService | null = null;
let observabilitySingleton: ObservabilityService | null = null;

export function getStore(): Store {
  storeSingleton ??= new PrismaStore(prisma);
  return storeSingleton;
}

export function getRateLimiter(): RateLimiter {
  limiterSingleton ??= new ResilientRateLimiter(new RedisRateLimiter(redis));
  return limiterSingleton;
}

export function getIdempotencyStore(): IdempotencyStore {
  if (!idempotencySingleton) {
    idempotencySingleton =
      process.env.NODE_ENV === 'test'
        ? new MemoryIdempotencyStore()
        : new ResilientIdempotencyStore(new RedisIdempotencyStore(redis));
  }
  return idempotencySingleton;
}

export function getStorage(): StorageAdapter {
  if (!storageSingleton) {
    const env = getServerEnv();
    storageSingleton = new S3Storage({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      bucket: env.S3_BUCKET,
      accessKeyId: env.S3_ACCESS_KEY,
      secretAccessKey: env.S3_SECRET_KEY,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
    });
  }

  return storageSingleton;
}

export function getMediaService(): MediaService {
  if (!mediaSingleton) {
    const env = getServerEnv();
    const store = getStore();
    const storage = getStorage();

    const worker = new MediaWorker({ store, storage });
    const queue = new MediaQueue(async (id) => {
      await worker.process(id);
    }, env.MEDIA_CONCURRENCY);

    mediaSingleton = new MediaService({
      store,
      storage,
      queue,
      secret: env.APP_SECRET,
      bucket: env.S3_BUCKET,
      presignTtlSeconds: env.S3_PRESIGN_TTL_SECONDS,
    });
  }

  return mediaSingleton;
}

export function getBookService(): BookService {
  if (!bookSingleton) {
    const env = getServerEnv();
    bookSingleton = new BookService({
      store: getStore(),
      secret: env.APP_SECRET,
      storage: getStorage(),
      presignTtlSeconds: env.S3_PRESIGN_TTL_SECONDS,
    });
  }

  return bookSingleton;
}

export function getMusicService(): MusicService {
  if (!musicSingleton) {
    const env = getServerEnv();
    musicSingleton = new MusicService({
      store: getStore(),
      secret: env.APP_SECRET,
      storage: getStorage(),
      presignTtlSeconds: env.S3_PRESIGN_TTL_SECONDS,
    });
  }

  return musicSingleton;
}

export function getRetrospectiveService(): RetrospectiveService {
  if (!retrospectiveSingleton) {
    const env = getServerEnv();
    retrospectiveSingleton = new RetrospectiveService({
      store: getStore(),
      secret: env.APP_SECRET,
      storage: getStorage(),
      presignTtlSeconds: env.S3_PRESIGN_TTL_SECONDS,
    });
  }

  return retrospectiveSingleton;
}

export function getWritingService(): WritingService {
  if (!writingSingleton) {
    const env = getServerEnv();
    writingSingleton = new WritingService({
      store: getStore(),
      secret: env.APP_SECRET,
      provider: createLlmProvider(env),
      dailyLimit: env.LLM_DAILY_LIMIT,
    });
  }

  return writingSingleton;
}

export function getWizardService(): WizardService {
  if (!wizardSingleton) {
    const env = getServerEnv();
    wizardSingleton = new WizardService({
      store: getStore(),
      secret: env.APP_SECRET,
    });
  }

  return wizardSingleton;
}

export function getPublicationService(): PublicationService {
  if (!publicationSingleton) {
    const env = getServerEnv();
    publicationSingleton = new PublicationService({
      store: getStore(),
      secret: env.APP_SECRET,
      book: getBookService(),
    });
  }

  return publicationSingleton;
}

export function getExportService(): ExportService {
  if (!exportSingleton) {
    const env = getServerEnv();
    exportSingleton = new ExportService({
      store: getStore(),
      secret: env.APP_SECRET,
      storage: getStorage(),
      book: getBookService(),
    });
  }

  return exportSingleton;
}

export function getReportService(): ReportService {
  if (!reportSingleton) {
    const env = getServerEnv();
    reportSingleton = new ReportService({
      store: getStore(),
      secret: env.APP_SECRET,
    });
  }

  return reportSingleton;
}

function retentionConfig(env: ReturnType<typeof getServerEnv>) {
  return {
    albumRetentionDays: env.RETENTION_ALBUM_DAYS,
    abandonedAssetHours: env.RETENTION_ASSET_HOURS,
    draftRetentionDays: env.RETENTION_DRAFT_DAYS,
    reportRetentionDays: env.RETENTION_REPORT_DAYS,
  };
}

export function getRetentionService(): RetentionService {
  if (!retentionSingleton) {
    const env = getServerEnv();
    retentionSingleton = new RetentionService({
      store: getStore(),
      storage: getStorage(),
      secret: env.APP_SECRET,
      ...retentionConfig(env),
    });
  }

  return retentionSingleton;
}

export function getObservabilityService(): ObservabilityService {
  if (!observabilitySingleton) {
    const env = getServerEnv();
    observabilitySingleton = new ObservabilityService({
      store: getStore(),
      secret: env.APP_SECRET,
      retention: retentionConfig(env),
      maintenanceEnabled: Boolean(env.MAINTENANCE_SECRET),
    });
  }

  return observabilitySingleton;
}

export interface Services {
  albums: AlbumService;
  content: ContentService;
  drafts: DraftService;
  limiter: RateLimiter;
  idempotency: IdempotencyStore;
  env: ReturnType<typeof getServerEnv>;
}

export function getServices(): Services {
  const env = getServerEnv();
  const store = getStore();

  return {
    albums: new AlbumService({
      store,
      secret: env.APP_SECRET,
      publicUrl: env.PUBLIC_URL,
      publicTokenTtlDays: env.PUBLIC_TOKEN_TTL_DAYS,
    }),
    content: new ContentService({ store, secret: env.APP_SECRET }),
    drafts: new DraftService({
      store,
      secret: env.APP_SECRET,
      ttlDays: env.DRAFT_TOKEN_TTL_DAYS,
    }),
    limiter: getRateLimiter(),
    idempotency: getIdempotencyStore(),
    env,
  };
}

/** Projeção segura para o criador: nunca devolve hash nem lookup. */
export function albumView(album: AlbumRecord) {
  return {
    id: album.id,
    slug: album.slug,
    status: album.status,
    title: album.title,
    locale: album.locale,
    themeKey: album.themeKey,
    settings: album.settings,
    hasPublicToken: Boolean(album.publicTokenHash),
    publicTokenExpiresAt: album.publicTokenExpiresAt?.toISOString() ?? null,
    createdAt: album.createdAt.toISOString(),
    updatedAt: album.updatedAt.toISOString(),
    publishedAt: album.publishedAt?.toISOString() ?? null,
    deletedAt: album.deletedAt?.toISOString() ?? null,
  };
}

export function personView(person: {
  id: string;
  role: string;
  name: string;
  relation: string | null;
  order: number;
}) {
  return {
    id: person.id,
    role: person.role,
    name: person.name,
    relation: person.relation,
    order: person.order,
  };
}

export function spreadView(spread: {
  id: string;
  layoutId: string;
  chapterId: string | null;
  order: number;
  locked: boolean;
  data: Record<string, unknown>;
}) {
  return {
    id: spread.id,
    layoutId: spread.layoutId,
    chapterId: spread.chapterId,
    order: spread.order,
    locked: spread.locked,
    data: spread.data,
  };
}

export function letterView(letter: {
  id: string;
  kind: string;
  title: string | null;
  body: string;
  spreadId: string | null;
  order: number;
}) {
  return {
    id: letter.id,
    kind: letter.kind,
    title: letter.title,
    body: letter.body,
    spreadId: letter.spreadId,
    order: letter.order,
  };
}

export function draftView(draft: {
  id: string;
  albumId: string | null;
  revision: number;
  payload: Record<string, unknown>;
  updatedAt: Date;
  expiresAt: Date;
}) {
  return {
    id: draft.id,
    albumId: draft.albumId,
    revision: draft.revision,
    payload: draft.payload,
    updatedAt: draft.updatedAt.toISOString(),
    expiresAt: draft.expiresAt.toISOString(),
  };
}
