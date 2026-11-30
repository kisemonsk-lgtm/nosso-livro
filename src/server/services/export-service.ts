import JSZip from 'jszip';
import { authenticateEdit } from '../auth';
import type { AlbumRecord, AlbumStatus, AlbumTrackRecord, LetterKind, PersonRole } from '../domain';
import { AppError } from '../errors';
import { resolveLayout } from '../layouts';
import type { StorageAdapter } from '../media/storage';
import type { Store } from '../store';
import { chooseVariant, type BookService, type BookSpread, type BookView } from './book-service';
import { AI_ASSISTED_NOTICE } from './publication-service';

export type ExportFileKind = 'photo' | 'audio' | 'text';

export interface ExportFileEntry {
  path: string;
  kind: ExportFileKind;
  bytes: number;
  contentType: string;
}

export interface ExportWarning {
  code: 'missing_asset' | 'missing_variant' | 'missing_media' | 'missing_clip';
  message: string;
}

export interface ExportSpread {
  index: number;
  layoutId: string;
  layoutName: string;
  role: string;
  title: string | null;
  text: string | null;
  date: string | null;
  caption: string | null;
  quote: { text: string; attribution: string | null } | null;
  letter: {
    kind: LetterKind;
    title: string | null;
    body: string;
    aiAssisted: boolean;
  } | null;
  photoFiles: string[];
  audioFile: string | null;
  retrospective: boolean;
}

export interface ExportManifest {
  version: 1;
  generatedAt: string;
  album: {
    id: string;
    title: string | null;
    themeKey: string;
    locale: string;
    status: AlbumStatus;
    publishedAt: string | null;
    expiresAt: string | null;
  };
  book: {
    mode: BookView['mode'];
    seed: string;
    stats: BookView['stats'];
    warnings: string[];
  };
  people: Array<{
    name: string;
    role: PersonRole;
    relation: string | null;
    order: number;
  }>;
  letters: Array<{
    kind: LetterKind;
    title: string | null;
    body: string;
    aiAssisted: boolean;
    order: number;
  }>;
  music: Array<{
    title: string;
    artist: string | null;
    license: string | null;
    licenseUrl: string | null;
    startMs: number;
    endMs: number | null;
    file: string | null;
  }>;
  spreads: ExportSpread[];
  aiAssisted: { letters: number; notice: string | null };
  files: ExportFileEntry[];
  warnings: ExportWarning[];
}

export interface ExportArchive {
  filename: string;
  data: Buffer;
  manifest: ExportManifest;
}

export interface ExportServiceDeps {
  store: Store;
  secret: string;
  storage: StorageAdapter;
  book: BookService;
  now?: () => Date;
  maxArchiveBytes?: number;
}

const DEFAULT_MAX_ARCHIVE_BYTES = 200 * 1024 * 1024;

const MIME_BY_EXTENSION: Record<string, string> = {
  avif: 'image/avif',
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  aac: 'audio/aac',
};

function extensionFor(format: string): string {
  const normalized = format.toLowerCase();
  return normalized === 'jpeg' ? 'jpg' : normalized;
}

function contentTypeFor(extension: string): string {
  return MIME_BY_EXTENSION[extension] ?? 'application/octet-stream';
}

function slugify(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'arquivo'
  );
}

function pad(index: number): string {
  return String(index).padStart(3, '0');
}

function isoDate(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function textBytes(value: string): number {
  return Buffer.byteLength(value, 'utf8');
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function renderBookText(manifest: ExportManifest): string {
  const lines: string[] = [];
  const title = manifest.album.title ?? 'Nosso livro';
  lines.push(title);
  lines.push('='.repeat(title.length));
  lines.push('');
  lines.push(
    `${manifest.book.stats.spreads} spreads · ${manifest.book.stats.photos} fotos · ${manifest.book.stats.letters} textos · ${manifest.book.stats.tracks} faixas`,
  );
  lines.push(`Tema: ${manifest.album.themeKey}`);
  lines.push(`Gerado em: ${manifest.generatedAt}`);
  lines.push('');

  if (manifest.people.length > 0) {
    lines.push('PESSOAS');
    for (const person of manifest.people) {
      lines.push(
        `- ${person.name} (${person.role.toLowerCase()}${person.relation ? `, ${person.relation}` : ''})`,
      );
    }
    lines.push('');
  }

  for (const spread of manifest.spreads) {
    lines.push('-'.repeat(60));
    lines.push(`SPREAD ${spread.index + 1} · ${spread.layoutName} · ${spread.role}`);
    if (spread.title) lines.push(`Título: ${spread.title}`);
    if (spread.date) lines.push(`Data: ${spread.date}`);
    if (spread.text) {
      lines.push('');
      lines.push(spread.text);
    }
    if (spread.letter) {
      lines.push('');
      if (spread.letter.title) lines.push(`Carta: ${spread.letter.title}`);
      lines.push(spread.letter.body);
      if (spread.letter.aiAssisted)
        lines.push('[texto com assistência de IA, revisado pelo criador]');
    }
    if (spread.quote) {
      lines.push('');
      lines.push(`“${spread.quote.text}”`);
      if (spread.quote.attribution) lines.push(`— ${spread.quote.attribution}`);
    }
    if (spread.caption) {
      lines.push('');
      lines.push(`Legenda: ${spread.caption}`);
    }
    if (spread.photoFiles.length > 0) {
      lines.push('');
      lines.push(`Fotos: ${spread.photoFiles.join(', ')}`);
    }
    if (spread.audioFile) {
      lines.push(`Áudio: ${spread.audioFile}`);
    }
    lines.push('');
  }

  if (manifest.music.length > 0) {
    lines.push('MÚSICA');
    for (const track of manifest.music) {
      lines.push(
        `- ${track.title}${track.artist ? ` · ${track.artist}` : ''}${track.license ? ` · ${track.license}` : ''}${track.file ? ` (${track.file})` : ''}`,
      );
    }
    lines.push('');
  }

  if (manifest.letters.length > 0) {
    lines.push('CARTAS DO ÁLBUM');
    for (const letter of manifest.letters) {
      lines.push('');
      lines.push(
        letter.title ? `${letter.title} (${letter.kind.toLowerCase()})` : letter.kind.toLowerCase(),
      );
      lines.push(letter.body);
      if (letter.aiAssisted) lines.push('[texto com assistência de IA, revisado pelo criador]');
    }
    lines.push('');
  }

  if (manifest.aiAssisted.notice) {
    lines.push('AVISO DE IA');
    lines.push(manifest.aiAssisted.notice);
    lines.push('');
  }

  if (manifest.warnings.length > 0) {
    lines.push('AVISOS DA EXPORTAÇÃO');
    for (const warning of manifest.warnings) {
      lines.push(`- ${warning.code}: ${warning.message}`);
    }
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

function renderReadme(manifest: ExportManifest): string {
  return [
    'NOSSO LIVRO — ARQUIVO DO ÁLBUM',
    '',
    `Álbum: ${manifest.album.title ?? 'Sem título'}`,
    `Gerado em: ${manifest.generatedAt}`,
    '',
    'Conteúdo:',
    '- manifest.json: metadados do álbum, spreads, pessoas, cartas e arquivos.',
    '- livro.txt: o texto do livro em ordem de leitura.',
    '- fotos/: variantes processadas usadas no livro (sem EXIF/GPS).',
    '- musica/: clipes de até 30 s usados na trilha.',
    '',
    'PDF e impressão:',
    'Abra a versão de impressão no Nosso Livro e use “Imprimir / Salvar como PDF”.',
    'A impressão usa os mesmos 34 layouts da leitura, com uma página 4:3 por spread.',
    'Este ZIP não inclui um PDF pronto; ele guarda os textos e a mídia para arquivo.',
    '',
    'Privacidade:',
    'O arquivo contém o conteúdo do livro e deve ser guardado como material privado.',
    'Fotos originais com metadados não são incluídas; apenas as variantes processadas.',
    '',
  ].join('\n');
}

/**
 * Exportação do livro salvo. O manifesto é barato e não lê bytes; o arquivo ZIP
 * baixa as variantes de imagem e os clipes de áudio já processados. O PDF é
 * obtido pela versão de impressão, que usa o mesmo renderizador dos 34 layouts.
 */
export class ExportService {
  private readonly store: Store;
  private readonly secret: string;
  private readonly storage: StorageAdapter;
  private readonly book: BookService;
  private readonly now: () => Date;
  private readonly maxArchiveBytes: number;

  constructor(deps: ExportServiceDeps) {
    this.store = deps.store;
    this.secret = deps.secret;
    this.storage = deps.storage;
    this.book = deps.book;
    this.now = deps.now ?? (() => new Date());
    this.maxArchiveBytes = deps.maxArchiveBytes ?? DEFAULT_MAX_ARCHIVE_BYTES;
  }

  async manifest(albumId: string, token: string | null): Promise<ExportManifest> {
    const { manifest } = await this.collect(albumId, token, false);
    return manifest;
  }

  async archive(albumId: string, token: string | null): Promise<ExportArchive> {
    const { album, manifest, buffers } = await this.collect(albumId, token, true);
    const text = renderBookText(manifest);
    const readme = renderReadme(manifest);

    const zip = new JSZip();
    for (const [path, data] of buffers) {
      zip.file(path, data, { compression: 'STORE' });
    }
    zip.file('livro.txt', text);
    zip.file('LEIA-ME.txt', readme);
    zip.file('manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);

    const data = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    const date = this.now().toISOString().slice(0, 10);
    const filename = `nosso-livro-${slugify(album.title ?? album.slug)}-${date}.zip`;

    return { filename, data, manifest };
  }

  private async collect(
    albumId: string,
    token: string | null,
    fetchMedia: boolean,
  ): Promise<{
    album: AlbumRecord;
    manifest: ExportManifest;
    buffers: Map<string, Buffer>;
  }> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    const [book, people, letters, tracks, assets] = await Promise.all([
      this.book.publicView(album),
      this.store.listPeople(album.id),
      this.store.listLetters(album.id),
      this.store.listAlbumTracks(album.id),
      this.store.listAssets(album.id),
    ]);

    const warnings: ExportWarning[] = [];
    const files: ExportFileEntry[] = [];
    const buffers = new Map<string, Buffer>();
    let totalBytes = 0;

    const assetById = new Map(assets.map((asset) => [asset.id, asset]));
    const altByPhotoId = new Map<string, string>();
    for (const spread of book.spreads) {
      for (const photo of spread.photos) {
        altByPhotoId.set(photo.id, photo.alt);
      }
    }

    const photoPathById = new Map<string, string>();
    const photoIds = unique(
      book.spreads.flatMap((spread) => spread.photos.map((photo) => photo.id)),
    );

    for (const [index, photoId] of photoIds.entries()) {
      const asset = assetById.get(photoId);
      if (!asset) {
        warnings.push({
          code: 'missing_asset',
          message: `A foto ${altByPhotoId.get(photoId) ?? photoId} não está mais no álbum.`,
        });
        continue;
      }

      const variant = chooseVariant(await this.store.listVariants(photoId));
      if (!variant) {
        warnings.push({
          code: 'missing_variant',
          message: `A foto ${altByPhotoId.get(photoId) ?? photoId} não tem variante processada.`,
        });
        continue;
      }

      const extension = extensionFor(variant.format);
      const name = asset.originalName ?? altByPhotoId.get(photoId) ?? `foto-${index + 1}`;
      const path = `fotos/${pad(index + 1)}-${slugify(name)}.${extension}`;

      let data: Buffer | null = null;
      if (fetchMedia) {
        try {
          data = await this.storage.get(variant.storageKey);
        } catch {
          warnings.push({
            code: 'missing_media',
            message: `A variante de ${name} não pôde ser lida do storage.`,
          });
          continue;
        }
      }

      const bytes = data?.length ?? variant.bytes;
      totalBytes += bytes;
      if (fetchMedia && totalBytes > this.maxArchiveBytes) {
        throw new AppError(
          413,
          'export_too_large',
          'O arquivo passaria do limite de 200 MB. Exporte em partes ou remova mídia.',
        );
      }

      photoPathById.set(photoId, path);
      files.push({ path, kind: 'photo', bytes, contentType: contentTypeFor(extension) });
      if (data) buffers.set(path, data);
    }

    const trackById = new Map(tracks.map((track) => [track.id, track]));
    const audioIds = unique(
      book.spreads.flatMap((spread) => (spread.audio ? [spread.audio.albumTrackId] : [])),
    );
    const audioPathById = new Map<string, string>();

    for (const [index, trackId] of audioIds.entries()) {
      const track = trackById.get(trackId);
      if (!track?.clipKey) {
        warnings.push({
          code: 'missing_clip',
          message: `O clipe da faixa ${track?.title ?? trackId} não está disponível.`,
        });
        continue;
      }

      const extension = track.clipKey.toLowerCase().endsWith('.mp3') ? 'mp3' : 'm4a';
      const title = track.title ?? `faixa-${index + 1}`;
      const path = `musica/${pad(index + 1)}-${slugify(title)}.${extension}`;

      let data: Buffer | null = null;
      if (fetchMedia) {
        try {
          data = await this.storage.get(track.clipKey);
        } catch {
          warnings.push({
            code: 'missing_media',
            message: `O clipe de ${title} não pôde ser lido do storage.`,
          });
          continue;
        }
      }

      const bytes = data?.length ?? 0;
      totalBytes += bytes;
      if (fetchMedia && totalBytes > this.maxArchiveBytes) {
        throw new AppError(
          413,
          'export_too_large',
          'O arquivo passaria do limite de 200 MB. Exporte em partes ou remova mídia.',
        );
      }

      audioPathById.set(trackId, path);
      files.push({ path, kind: 'audio', bytes, contentType: contentTypeFor(extension) });
      if (data) buffers.set(path, data);
    }

    const spreads: ExportSpread[] = book.spreads.map((spread: BookSpread) => ({
      index: spread.index,
      layoutId: spread.layoutId,
      layoutName: resolveLayout(spread.layoutId).name,
      role: spread.role,
      title: spread.title ?? null,
      text: spread.text ?? null,
      date: spread.date ?? null,
      caption: spread.caption ?? null,
      quote: spread.quote
        ? { text: spread.quote.text, attribution: spread.quote.attribution ?? null }
        : null,
      letter: spread.letter
        ? {
            kind: spread.letter.kind,
            title: spread.letter.title,
            body: spread.letter.body,
            aiAssisted: spread.letter.aiAssisted ?? false,
          }
        : null,
      photoFiles: spread.photos
        .map((photo) => photoPathById.get(photo.id))
        .filter((value): value is string => Boolean(value)),
      audioFile: spread.audio ? (audioPathById.get(spread.audio.albumTrackId) ?? null) : null,
      retrospective: Boolean(spread.retrospective),
    }));

    const assisted = letters.filter((letter) => letter.aiAssisted).length;
    const music = tracks.map((track: AlbumTrackRecord) => ({
      title: track.title ?? 'Faixa sem título',
      artist: track.artist,
      license: track.license,
      licenseUrl: track.licenseUrl,
      startMs: track.startMs,
      endMs: track.endMs,
      file: audioPathById.get(track.id) ?? null,
    }));

    const manifest: ExportManifest = {
      version: 1,
      generatedAt: this.now().toISOString(),
      album: {
        id: album.id,
        title: album.title,
        themeKey: album.themeKey,
        locale: album.locale,
        status: album.status,
        publishedAt: isoDate(album.publishedAt),
        expiresAt: isoDate(album.publicTokenExpiresAt),
      },
      book: {
        mode: book.mode,
        seed: book.seed,
        stats: book.stats,
        warnings: book.warnings,
      },
      people: people.map((person) => ({
        name: person.name,
        role: person.role,
        relation: person.relation,
        order: person.order,
      })),
      letters: letters.map((letter) => ({
        kind: letter.kind,
        title: letter.title,
        body: letter.body,
        aiAssisted: letter.aiAssisted,
        order: letter.order,
      })),
      music,
      spreads,
      aiAssisted: {
        letters: assisted,
        notice: assisted > 0 ? AI_ASSISTED_NOTICE : null,
      },
      files,
      warnings,
    };

    const text = renderBookText(manifest);
    const readme = renderReadme(manifest);
    manifest.files.push(
      {
        path: 'livro.txt',
        kind: 'text',
        bytes: textBytes(text),
        contentType: 'text/plain; charset=utf-8',
      },
      {
        path: 'LEIA-ME.txt',
        kind: 'text',
        bytes: textBytes(readme),
        contentType: 'text/plain; charset=utf-8',
      },
    );

    return { album, manifest, buffers };
  }
}
