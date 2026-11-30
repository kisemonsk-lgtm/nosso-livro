import { describe, expect, it, vi } from 'vitest';
import { composeAlbum } from '@/server/compose';
import type { CreateMusicTrackInput } from '@/server/store';
import { MemoryStorage } from '@/server/media/storage';
import { BookService } from '@/server/services/book-service';
import { MusicService, type MusicLimits } from '@/server/services/music-service';
import { TEST_SECRET, createTestAlbum, makeHarness, type Harness } from './helpers';

function makeMusic(limits?: Partial<MusicLimits>) {
  const harness = makeHarness();
  const storage = new MemoryStorage();
  const clip = vi.fn(async (_buffer: Buffer, startMs: number, endMs: number) => ({
    data: Buffer.from(`clip:${startMs}-${endMs}`),
    format: 'm4a',
  }));

  const music = new MusicService({
    store: harness.store,
    storage,
    secret: TEST_SECRET,
    presignTtlSeconds: 900,
    limits,
    clipAudio: clip,
  });

  return { harness, storage, music, clip };
}

type Context = ReturnType<typeof makeMusic>;

async function seedTrack(
  context: Context,
  overrides: Partial<CreateMusicTrackInput> = {},
): Promise<CreateMusicTrackInput & { id: string }> {
  const input: CreateMusicTrackInput = {
    title: 'Manhã de domingo',
    artist: 'Estúdio Nosso Livro',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    audioKey: 'music/catalog/manha.m4a',
    durationMs: 120_000,
    ...overrides,
  };

  const track = await context.harness.store.createMusicTrack(input);
  await context.storage.put(input.audioKey, Buffer.from('audio-original'), 'audio/mp4');
  return { ...input, id: track.id };
}

async function addAudioAsset(
  harness: Harness,
  storage: MemoryStorage,
  albumId: string,
  options: { ready?: boolean; durationMs?: number; album?: string } = {},
) {
  const key = `albums/${options.album ?? albumId}/audio/${Math.random().toString(36).slice(2)}.m4a`;
  const asset = await harness.store.createAsset({
    albumId,
    kind: 'AUDIO',
    bucket: 'livro',
    storageKey: key,
    originalName: 'trilha.m4a',
    mime: 'audio/mp4',
    bytes: 100,
  });

  await harness.store.updateAsset(asset.id, {
    status: options.ready === false ? 'PROCESSING' : 'READY',
    durationMs: options.durationMs ?? 90_000,
    processedAt: new Date('2026-01-02'),
  });

  await harness.store.upsertVariant({
    assetId: asset.id,
    label: 'aac',
    format: 'm4a',
    storageKey: `${key}.variants/aac.m4a`,
    bytes: 10,
  });
  await storage.put(`${key}.variants/aac.m4a`, Buffer.from('audio-aac'), 'audio/mp4');

  return asset;
}

async function addImage(harness: Harness, albumId: string, name = 'foto.jpg') {
  const asset = await harness.store.createAsset({
    albumId,
    kind: 'IMAGE',
    bucket: 'livro',
    storageKey: `albums/${albumId}/image/${Math.random().toString(36).slice(2)}.jpg`,
    originalName: name,
    mime: 'image/jpeg',
    bytes: 100,
  });
  await harness.store.updateAsset(asset.id, {
    status: 'READY',
    width: 1600,
    height: 1200,
    processedAt: new Date('2026-01-02'),
  });
  await harness.store.upsertVariant({
    assetId: asset.id,
    label: '1280',
    format: 'webp',
    width: 1280,
    storageKey: `albums/${albumId}/image/${asset.id}.webp`,
    bytes: 10,
  });
  return asset;
}

describe('MusicService — catálogo', () => {
  it('lista apenas faixas ativas e limita o clipe a 30 s', async () => {
    const context = makeMusic();
    await seedTrack(context);
    await seedTrack(context, {
      title: 'Curta',
      audioKey: 'music/catalog/curta.m4a',
      durationMs: 18_000,
    });
    await seedTrack(context, {
      title: 'Desativada',
      audioKey: 'music/catalog/off.m4a',
      active: false,
    });

    const catalog = await context.music.catalog();

    expect(catalog).toHaveLength(2);
    expect(catalog.find((track) => track.title === 'Manhã de domingo')?.clipMs).toBe(30_000);
    expect(catalog.find((track) => track.title === 'Curta')?.clipMs).toBe(18_000);
  });
});

describe('MusicService — seleção', () => {
  it('adiciona faixa do catálogo, gera clipe e assina a URL', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const track = await seedTrack(context);

    const added = await context.music.add(album.albumId, album.editToken, { trackId: track.id });

    expect(added.source).toBe('catalog');
    expect(added.title).toBe('Manhã de domingo');
    expect(added.artist).toBe('Estúdio Nosso Livro');
    expect(added.license).toBe('CC0 1.0');
    expect(added.startMs).toBe(0);
    expect(added.endMs).toBe(30_000);
    expect(added.clipMs).toBe(30_000);
    expect(added.url).toContain('memory://get/');
    expect(added.available).toBe(true);

    expect(context.clip).toHaveBeenCalledWith(Buffer.from('audio-original'), 0, 30_000);

    const clipKey = `albums/${album.albumId}/music/${added.id}.m4a`;
    expect(context.storage.objects.get(clipKey)?.body.toString()).toBe('clip:0-30000');

    const list = await context.music.list(album.albumId, album.editToken);
    expect(list).toHaveLength(1);
    expect(list[0]?.url).toContain(encodeURIComponent(clipKey));

    expect(context.harness.store.audits.at(-1)).toMatchObject({
      action: 'music.add',
      entityType: 'AlbumTrack',
      entityId: added.id,
    });
  });

  it('respeita início e fim pedidos e recusa trecho acima de 30 s', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const track = await seedTrack(context);
    const other = await seedTrack(context, {
      title: 'Mar de dentro',
      audioKey: 'music/catalog/mar.m4a',
    });

    const added = await context.music.add(album.albumId, album.editToken, {
      trackId: track.id,
      startMs: 40_000,
      endMs: 60_000,
    });
    expect(added.startMs).toBe(40_000);
    expect(added.endMs).toBe(60_000);
    expect(added.clipMs).toBe(20_000);

    await expect(
      context.music.add(album.albumId, album.editToken, {
        trackId: other.id,
        startMs: 0,
        endMs: 30_001,
      }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('recusa faixa repetida, faixa inexistente e limite do álbum', async () => {
    const context = makeMusic({ maxTracksPerAlbum: 2 });
    const album = await createTestAlbum(context.harness);
    const first = await seedTrack(context);
    const second = await seedTrack(context, {
      title: 'Mar de dentro',
      audioKey: 'music/catalog/mar.m4a',
    });
    const third = await seedTrack(context, {
      title: 'Rua de trás',
      audioKey: 'music/catalog/rua.m4a',
    });

    await expect(
      context.music.add(album.albumId, album.editToken, { trackId: 'nao-existe' }),
    ).rejects.toMatchObject({ status: 422 });

    await context.music.add(album.albumId, album.editToken, { trackId: first.id });
    await expect(
      context.music.add(album.albumId, album.editToken, { trackId: first.id }),
    ).rejects.toMatchObject({ status: 409, code: 'duplicate_track' });

    await context.music.add(album.albumId, album.editToken, { trackId: second.id });
    await expect(
      context.music.add(album.albumId, album.editToken, { trackId: third.id }),
    ).rejects.toMatchObject({ status: 409, code: 'track_limit' });
  });

  it('aceita upload READY com confirmação de responsabilidade', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const asset = await addAudioAsset(context.harness, context.storage, album.albumId);

    const added = await context.music.add(album.albumId, album.editToken, {
      assetId: asset.id,
      title: 'Voz da varanda',
      artist: 'Ana',
      rightsConfirmed: true,
      startMs: 10_000,
      endMs: 25_000,
    });

    expect(added.source).toBe('upload');
    expect(added.title).toBe('Voz da varanda');
    expect(added.artist).toBe('Ana');
    expect(added.license).toBe('Conteúdo enviado pelo criador');
    expect(added.clipMs).toBe(15_000);
    expect(added.url).toContain('memory://get/');
    expect(context.clip).toHaveBeenCalledWith(Buffer.from('audio-aac'), 10_000, 25_000);
  });

  it('recusa upload sem confirmação, sem título, pendente ou de outro álbum', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const other = await createTestAlbum(context.harness);
    const asset = await addAudioAsset(context.harness, context.storage, album.albumId);
    const pending = await addAudioAsset(context.harness, context.storage, album.albumId, {
      ready: false,
    });
    const foreign = await addAudioAsset(context.harness, context.storage, other.albumId, {
      album: album.albumId,
    });

    await expect(
      context.music.add(album.albumId, album.editToken, {
        assetId: asset.id,
        title: 'Sem confirmação',
      }),
    ).rejects.toMatchObject({ status: 422 });

    await expect(
      context.music.add(album.albumId, album.editToken, {
        assetId: asset.id,
        rightsConfirmed: true,
      }),
    ).rejects.toMatchObject({ status: 422 });

    await expect(
      context.music.add(album.albumId, album.editToken, {
        assetId: pending.id,
        title: 'Ainda processando',
        rightsConfirmed: true,
      }),
    ).rejects.toMatchObject({ status: 409, code: 'asset_not_ready' });

    await expect(
      context.music.add(album.albumId, album.editToken, {
        assetId: foreign.id,
        title: 'De outro álbum',
        rightsConfirmed: true,
      }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('atualiza trecho regenerando o clipe e remove a faixa', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const track = await seedTrack(context);

    const added = await context.music.add(album.albumId, album.editToken, { trackId: track.id });
    const firstKey = `albums/${album.albumId}/music/${added.id}.m4a`;

    const updated = await context.music.update(album.albumId, added.id, album.editToken, {
      startMs: 60_000,
      endMs: 80_000,
      gainDb: -3,
    });

    expect(updated.startMs).toBe(60_000);
    expect(updated.endMs).toBe(80_000);
    expect(updated.gainDb).toBe(-3);
    expect(context.storage.objects.get(firstKey)?.body.toString()).toBe('clip:60000-80000');

    await context.music.remove(album.albumId, added.id, album.editToken);
    expect(await context.music.list(album.albumId, album.editToken)).toEqual([]);
    expect(context.harness.store.audits.at(-1)?.action).toBe('music.remove');

    await expect(
      context.music.remove(album.albumId, added.id, album.editToken),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('reordena somente com todos os ids do álbum', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const first = await seedTrack(context);
    const second = await seedTrack(context, {
      title: 'Mar de dentro',
      audioKey: 'music/catalog/mar.m4a',
    });

    const one = await context.music.add(album.albumId, album.editToken, { trackId: first.id });
    const two = await context.music.add(album.albumId, album.editToken, { trackId: second.id });

    await expect(
      context.music.reorder(album.albumId, album.editToken, { ids: [one.id] }),
    ).rejects.toMatchObject({ status: 422 });

    const reordered = await context.music.reorder(album.albumId, album.editToken, {
      ids: [two.id, one.id],
    });

    expect(reordered.map((track) => track.id)).toEqual([two.id, one.id]);
    expect(reordered.map((track) => track.order)).toEqual([0, 1]);
  });

  it('recusa trecho inválido e áudio sem duração', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const zero = await seedTrack(context, {
      title: 'Sem duração',
      audioKey: 'music/catalog/zero.m4a',
      durationMs: 0,
    });
    const short = await seedTrack(context, {
      title: 'Curta',
      audioKey: 'music/catalog/curta.m4a',
      durationMs: 10_000,
    });

    await expect(
      context.music.add(album.albumId, album.editToken, { trackId: zero.id }),
    ).rejects.toMatchObject({ status: 422 });

    await expect(
      context.music.add(album.albumId, album.editToken, {
        trackId: short.id,
        startMs: 10_000,
      }),
    ).rejects.toMatchObject({ status: 422 });

    await expect(
      context.music.add(album.albumId, album.editToken, {
        trackId: short.id,
        startMs: 5_000,
        endMs: 5_000,
      }),
    ).rejects.toMatchObject({ status: 422 });

    await expect(
      context.music.add(album.albumId, album.editToken, {
        trackId: short.id,
        startMs: 0,
        endMs: 11_000,
      }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('recusa faixa cujo áudio sumiu do storage', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const track = await seedTrack(context);
    context.storage.objects.delete(track.audioKey);

    await expect(
      context.music.add(album.albumId, album.editToken, { trackId: track.id }),
    ).rejects.toMatchObject({ status: 422 });
    expect(await context.music.list(album.albumId, album.editToken)).toEqual([]);
  });

  it('aceita upload sem variante e usa o arquivo original', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const key = `albums/${album.albumId}/audio/original.m4a`;
    const asset = await context.harness.store.createAsset({
      albumId: album.albumId,
      kind: 'AUDIO',
      bucket: 'livro',
      storageKey: key,
      originalName: 'original.m4a',
      mime: 'audio/mp4',
      bytes: 100,
    });
    await context.harness.store.updateAsset(asset.id, {
      status: 'READY',
      durationMs: 90_000,
      processedAt: new Date('2026-01-02'),
    });
    await context.storage.put(key, Buffer.from('audio-original'), 'audio/mp4');

    const added = await context.music.add(album.albumId, album.editToken, {
      assetId: asset.id,
      title: 'Sem variante',
      rightsConfirmed: true,
    });

    expect(added.artist).toBe('Enviado pelo criador');
    expect(context.clip).toHaveBeenCalledWith(Buffer.from('audio-original'), 0, 30_000);
  });

  it('marca como indisponível quando o asset não está mais READY', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const asset = await addAudioAsset(context.harness, context.storage, album.albumId);
    await context.harness.store.createAlbumTrack({
      albumId: album.albumId,
      assetId: asset.id,
      title: 'Faixa quebrada',
      artist: 'Ana',
      license: 'Uso pessoal',
      order: 0,
      clipKey: 'clips/quebrado.m4a',
    });
    await context.harness.store.updateAsset(asset.id, { status: 'FAILED' });

    const [track] = await context.music.list(album.albumId, album.editToken);
    expect(track?.available).toBe(false);
    expect(track?.url).toBeNull();
    expect(track?.title).toBe('Faixa quebrada');
  });

  it('recusa atualizar trecho quando a fonte sumiu e remove faixa sem clipe', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const asset = await addAudioAsset(context.harness, context.storage, album.albumId);

    const added = await context.music.add(album.albumId, album.editToken, {
      assetId: asset.id,
      title: 'Vai quebrar',
      rightsConfirmed: true,
    });

    await context.harness.store.updateAsset(asset.id, { status: 'FAILED' });
    await expect(
      context.music.update(album.albumId, added.id, album.editToken, { startMs: 1000 }),
    ).rejects.toMatchObject({ status: 422 });

    const withoutClip = await context.harness.store.createAlbumTrack({
      albumId: album.albumId,
      assetId: asset.id,
      title: 'Sem clipe',
      order: 1,
    });
    await context.music.remove(album.albumId, withoutClip.id, album.editToken);
    expect(await context.harness.store.findAlbumTrack(album.albumId, withoutClip.id)).toBeNull();
  });

  it('atualiza ganho sem regerar clipe quando o trecho não muda', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const track = await seedTrack(context);
    const added = await context.music.add(album.albumId, album.editToken, { trackId: track.id });
    const calls = context.clip.mock.calls.length;

    const updated = await context.music.update(album.albumId, added.id, album.editToken, {
      gainDb: -6,
      fadeOutMs: 3000,
    });

    expect(updated.gainDb).toBe(-6);
    expect(updated.fadeOutMs).toBe(3000);
    expect(context.clip.mock.calls.length).toBe(calls);
  });

  it('recusa reordenação com ids repetidos', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);
    const first = await seedTrack(context);
    const second = await seedTrack(context, {
      title: 'Mar de dentro',
      audioKey: 'music/catalog/mar.m4a',
    });

    const one = await context.music.add(album.albumId, album.editToken, { trackId: first.id });
    await context.music.add(album.albumId, album.editToken, { trackId: second.id });

    await expect(
      context.music.reorder(album.albumId, album.editToken, { ids: [one.id, one.id] }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('devolve 404 para token inválido em todas as operações', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness);

    await expect(context.music.list(album.albumId, 'edt_errado')).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      context.music.add(album.albumId, 'edt_errado', { trackId: 'x' }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      context.music.update(album.albumId, 'x', 'edt_errado', { gainDb: 1 }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(context.music.remove(album.albumId, 'x', 'edt_errado')).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('Composição com música', () => {
  it('cria spreads l23/l24 com o áudio e conta as faixas', () => {
    const album = composeAlbum(
      {
        sections: [],
        music: [
          {
            albumTrackId: 't1',
            title: 'Manhã',
            subtitle: 'Estúdio',
            url: 'https://audio/1',
            startMs: 0,
            endMs: 30_000,
          },
          {
            albumTrackId: 't2',
            title: 'Mar',
            subtitle: 'Estúdio',
            url: 'https://audio/2',
            startMs: 0,
            endMs: 30_000,
          },
        ],
      },
      { seed: 'musica' },
    );

    expect(album.spreads.map((spread) => spread.layoutId)).toEqual(['l24', 'l24', 'l34']);
    expect(album.spreads[0]?.audio?.albumTrackId).toBe('t1');
    expect(album.stats.tracks).toBe(2);
  });

  it('usa l23 quando há foto disponível e preserva a foto', () => {
    const album = composeAlbum({
      sections: [
        {
          photos: [
            { id: 'p1', alt: 'Foto 1', width: 1600, height: 1200 },
            { id: 'p2', alt: 'Foto 2', width: 1600, height: 1200 },
          ],
        },
      ],
      music: [
        {
          albumTrackId: 't1',
          title: 'Manhã',
          url: 'https://audio/1',
          startMs: 0,
          endMs: 30_000,
        },
      ],
    });

    const musicSpread = album.spreads.find((spread) => spread.audio);
    expect(musicSpread?.layoutId).toBe('l23');
    expect(musicSpread?.photos).toHaveLength(1);
    expect(album.stats.photos).toBe(2);
  });
});

describe('BookService — música', () => {
  it('injeta a trilha na prévia, persiste o snapshot e resolve no modo salvo', async () => {
    const context = makeMusic();
    const album = await createTestAlbum(context.harness, { title: 'Com trilha' });
    const track = await seedTrack(context);
    await addImage(context.harness, album.albumId);
    await addImage(context.harness, album.albumId, 'segunda.jpg');

    const book = new BookService({
      store: context.harness.store,
      secret: TEST_SECRET,
      storage: context.storage,
      presignTtlSeconds: 900,
    });

    await context.music.add(album.albumId, album.editToken, { trackId: track.id });

    const preview = await book.preview(album.albumId, album.editToken, { seed: 'trilha' });
    const withAudio = preview.spreads.filter((spread) => spread.audio);

    expect(withAudio).toHaveLength(1);
    expect(withAudio[0]?.layoutId).toBe('l23');
    expect(withAudio[0]?.audio?.title).toBe('Manhã de domingo');
    expect(withAudio[0]?.audio?.url).toContain('memory://get/');
    expect(preview.stats.tracks).toBe(1);
    expect(preview.warnings).not.toContain('missing_media');

    const applied = await book.apply(album.albumId, album.editToken, {
      seed: 'trilha',
      replace: false,
    });
    expect(applied.created.tracks).toBe(1);

    const stored = await book.preview(album.albumId, album.editToken);
    expect(stored.mode).toBe('stored');
    expect(stored.stats.tracks).toBe(1);
    expect(stored.spreads.find((spread) => spread.audio)?.audio?.available).toBe(true);

    const spread = (await context.harness.store.listSpreads(album.albumId)).find((item) =>
      Boolean(item.data.audio),
    );
    expect(spread?.data.audio).toMatchObject({
      albumTrackId: withAudio[0]?.audio?.albumTrackId,
      title: 'Manhã de domingo',
      startMs: 0,
      endMs: 30_000,
    });
    expect(JSON.stringify(spread?.data.audio)).not.toContain('memory://');

    await context.music.remove(
      album.albumId,
      withAudio[0]?.audio?.albumTrackId as string,
      album.editToken,
    );

    const missing = await book.preview(album.albumId, album.editToken);
    expect(missing.warnings).toContain('missing_media');
    expect(missing.spreads.find((item) => item.audio)?.audio?.available).toBe(false);
  });
});
