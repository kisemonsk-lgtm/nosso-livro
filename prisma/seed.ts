/**
 * Seed mínimo e idempotente.
 * Não inventa memória: cria um álbum de demonstração claramente fictício e
 * registra o catálogo de músicas de demonstração.
 */
import { PrismaClient } from '@prisma/client';
import { MUSIC_CATALOG } from '../src/server/music/catalog';

const prisma = new PrismaClient();

const DEMO_SLUG = 'demo-fundacao';

async function main() {
  for (const track of MUSIC_CATALOG) {
    await prisma.musicTrack.upsert({
      where: { audioKey: track.audioKey },
      update: {
        title: track.title,
        artist: track.artist,
        license: track.license,
        licenseUrl: track.licenseUrl,
        durationMs: track.durationMs,
        active: true,
      },
      create: {
        title: track.title,
        artist: track.artist,
        license: track.license,
        licenseUrl: track.licenseUrl,
        audioKey: track.audioKey,
        durationMs: track.durationMs,
      },
    });
  }

  const album = await prisma.album.upsert({
    where: { slug: DEMO_SLUG },
    update: {},
    create: {
      slug: DEMO_SLUG,
      status: 'DRAFT',
      editTokenHash: 'seed-edit-token-hash',
      title: 'Álbum de demonstração',
      themeKey: 'papel',
      locale: 'pt-BR',
      people: {
        create: [
          { role: 'CREATOR', name: 'Pessoa A', order: 0 },
          { role: 'PARTNER', name: 'Pessoa B', order: 1 },
        ],
      },
      chapters: {
        create: [{ title: 'Começo', order: 0 }],
      },
    },
  });

  const spreadCount = await prisma.spread.count({ where: { albumId: album.id } });

  if (spreadCount === 0) {
    await prisma.spread.create({
      data: {
        albumId: album.id,
        layoutId: 'cover',
        order: 0,
        data: { seeded: true },
      },
    });
  }

  await prisma.letter.upsert({
    where: { id: 'seed-letter-demo' },
    update: {},
    create: {
      id: 'seed-letter-demo',
      albumId: album.id,
      kind: 'DEDICATION',
      title: 'Para quem ler depois',
      body: 'Este é um texto de demonstração. Substitua pela sua própria memória.',
    },
  });

  const track = await prisma.musicTrack.upsert({
    where: { audioKey: 'seed/silence.ogg' },
    update: {},
    create: {
      title: 'Silêncio de teste',
      artist: 'Nosso Livro',
      license: 'CC0',
      audioKey: 'seed/silence.ogg',
      durationMs: 3_000,
    },
  });

  await prisma.albumTrack.upsert({
    where: { albumId_order: { albumId: album.id, order: 0 } },
    update: {},
    create: { albumId: album.id, trackId: track.id, order: 0 },
  });

  console.warn(`Seed concluído: /album/${album.slug}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
