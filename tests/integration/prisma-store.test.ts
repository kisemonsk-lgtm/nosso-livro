import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AlbumService } from '@/server/services/album-service';
import { ContentService } from '@/server/services/content-service';
import { PrismaStore } from '@/server/store-prisma';

const databaseUrl = process.env.TEST_DATABASE_URL;
const describeDb = databaseUrl ? describe : describe.skip;

describeDb('PrismaStore — integração', () => {
  const createdAlbumIds: string[] = [];
  let client: PrismaClient;
  let albums: AlbumService;
  let content: ContentService;

  beforeAll(async () => {
    client = new PrismaClient({ datasourceUrl: databaseUrl });
    await client.$connect();

    const store = new PrismaStore(client);
    albums = new AlbumService({
      store,
      secret: 'integration-secret-000000000000000000000000',
      publicUrl: 'https://livro.test',
      publicTokenTtlDays: 30,
    });
    content = new ContentService({
      store,
      secret: 'integration-secret-000000000000000000000000',
    });
  });

  afterAll(async () => {
    if (!client) return;

    if (createdAlbumIds.length > 0) {
      await client.auditLog.deleteMany({
        where: {
          OR: [{ albumId: { in: createdAlbumIds } }, { entityId: { in: createdAlbumIds } }],
        },
      });
      await client.album.deleteMany({ where: { id: { in: createdAlbumIds } } });
    }

    await client.$disconnect();
  });

  it('cria, edita, publica, lê e apaga usando Postgres real', async () => {
    const created = await albums.create({
      locale: 'pt-BR',
      themeKey: 'papel',
      title: 'Integração',
    });
    createdAlbumIds.push(created.album.id);

    expect(created.album.status).toBe('DRAFT');

    const person = await content.addPerson(created.album.id, created.editToken, {
      role: 'CREATOR',
      name: 'Ana',
    });
    const spread = await content.addSpread(created.album.id, created.editToken, {
      layoutId: 'cover',
      data: { seed: true },
    });
    await content.addLetter(created.album.id, created.editToken, {
      kind: 'DEDICATION',
      body: 'Para você.',
      spreadId: spread.id,
    });

    const updated = await albums.update(created.album.id, created.editToken, { title: 'Novo' });
    expect(updated.title).toBe('Novo');

    const published = await albums.publish(created.album.id, created.editToken);
    expect(published.publicToken?.startsWith('pub_')).toBe(true);

    const publicAlbum = await albums.getPublic(published.publicToken);
    expect(publicAlbum.people[0]?.name).toBe('Ana');
    expect(publicAlbum.spreads[0]?.layoutId).toBe('cover');
    expect(publicAlbum.letters).toHaveLength(1);

    await expect(
      content.updatePerson(created.album.id, person.id, 'edt_errado', { name: 'X' }),
    ).rejects.toMatchObject({ status: 404 });

    await albums.unpublish(created.album.id, created.editToken);
    await expect(albums.getPublic(published.publicToken)).rejects.toMatchObject({ status: 404 });

    await albums.remove(created.album.id, created.editToken);
    await expect(albums.getForEdit(created.album.id, created.editToken)).rejects.toMatchObject({
      status: 404,
    });

    const audits = await client.auditLog.count({ where: { albumId: created.album.id } });
    expect(audits).toBeGreaterThan(0);
  });

  it('respeita o índice único de ordem de spread', async () => {
    const created = await albums.create({ locale: 'pt-BR', themeKey: 'papel' });
    createdAlbumIds.push(created.album.id);

    await content.addSpread(created.album.id, created.editToken, {
      layoutId: 'cover',
      order: 0,
      data: {},
    });

    await expect(
      content.addSpread(created.album.id, created.editToken, {
        layoutId: 'quote',
        order: 0,
        data: {},
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
