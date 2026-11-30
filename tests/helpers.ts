import { MemoryStore } from '@/server/memory-store';
import { AlbumService } from '@/server/services/album-service';
import { ContentService } from '@/server/services/content-service';
import { DraftService } from '@/server/services/draft-service';
import type { AlbumCreateInput } from '@/server/schemas';

export const TEST_SECRET = 'test-secret-0000000000000000000000000000';
export const TEST_PUBLIC_URL = 'https://livro.test';

export interface Harness {
  store: MemoryStore;
  albums: AlbumService;
  content: ContentService;
  drafts: DraftService;
  clock: { current: Date };
  advance: (ms: number) => void;
}

export function makeHarness(start = '2026-01-01T00:00:00.000Z'): Harness {
  const store = new MemoryStore();
  const clock = { current: new Date(start) };

  const albums = new AlbumService({
    store,
    secret: TEST_SECRET,
    publicUrl: TEST_PUBLIC_URL,
    publicTokenTtlDays: 30,
    now: () => clock.current,
  });

  const content = new ContentService({ store, secret: TEST_SECRET });

  const drafts = new DraftService({
    store,
    secret: TEST_SECRET,
    ttlDays: 30,
    now: () => clock.current,
  });

  return {
    store,
    albums,
    content,
    drafts,
    clock,
    advance: (ms: number) => {
      clock.current = new Date(clock.current.getTime() + ms);
    },
  };
}

export async function createTestAlbum(
  harness: Harness,
  input: Partial<AlbumCreateInput> = {},
): Promise<{ albumId: string; editToken: string; slug: string }> {
  const result = await harness.albums.create({
    locale: 'pt-BR',
    themeKey: 'papel',
    ...input,
  });

  return {
    albumId: result.album.id,
    editToken: result.editToken,
    slug: result.album.slug,
  };
}
