import { describe, expect, it } from 'vitest';
import { ConflictError, ValidationError } from '@/server/errors';
import { createTestAlbum, makeHarness } from './helpers';

async function setup() {
  const harness = makeHarness();
  const album = await createTestAlbum(harness);
  return { harness, ...album };
}

describe('ContentService — pessoas', () => {
  it('adiciona pessoas com ordem automática e atualiza', async () => {
    const { harness, albumId, editToken } = await setup();

    const first = await harness.content.addPerson(albumId, editToken, {
      role: 'CREATOR',
      name: 'Ana',
    });
    const second = await harness.content.addPerson(albumId, editToken, {
      role: 'PARTNER',
      name: 'Bê',
    });

    expect(first.order).toBe(0);
    expect(second.order).toBe(1);

    const updated = await harness.content.updatePerson(albumId, first.id, editToken, {
      name: 'Ana Maria',
    });
    expect(updated.name).toBe('Ana Maria');
  });

  it('remove pessoa e devolve 404 para id de outro álbum', async () => {
    const { harness, albumId, editToken } = await setup();
    const other = await createTestAlbum(harness);

    const person = await harness.content.addPerson(albumId, editToken, {
      role: 'OTHER',
      name: 'Ana',
    });

    await expect(
      harness.content.updatePerson(other.albumId, person.id, other.editToken, { name: 'X' }),
    ).rejects.toMatchObject({ status: 404 });

    await harness.content.removePerson(albumId, person.id, editToken);
    await expect(harness.content.removePerson(albumId, person.id, editToken)).rejects.toMatchObject(
      { status: 404 },
    );
  });
});

describe('ContentService — spreads', () => {
  it('cria spreads com ordem automática', async () => {
    const { harness, albumId, editToken } = await setup();

    const a = await harness.content.addSpread(albumId, editToken, { layoutId: 'cover', data: {} });
    const b = await harness.content.addSpread(albumId, editToken, {
      layoutId: 'fullbleed',
      data: {},
    });

    expect(a.order).toBe(0);
    expect(b.order).toBe(1);
  });

  it('recusa ordem duplicada na criação e na edição', async () => {
    const { harness, albumId, editToken } = await setup();

    const a = await harness.content.addSpread(albumId, editToken, {
      layoutId: 'cover',
      order: 3,
      data: {},
    });
    const b = await harness.content.addSpread(albumId, editToken, {
      layoutId: 'quote',
      order: 4,
      data: {},
    });

    await expect(
      harness.content.addSpread(albumId, editToken, { layoutId: 'map', order: 3, data: {} }),
    ).rejects.toBeInstanceOf(ConflictError);

    await expect(
      harness.content.updateSpread(albumId, b.id, editToken, { order: a.order }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('reordena somente com a lista completa do álbum', async () => {
    const { harness, albumId, editToken } = await setup();

    const a = await harness.content.addSpread(albumId, editToken, { layoutId: 'cover', data: {} });
    const b = await harness.content.addSpread(albumId, editToken, { layoutId: 'quote', data: {} });

    await harness.content.reorderSpreads(albumId, editToken, [b.id, a.id]);

    const spreads = await harness.store.listSpreads(albumId);
    expect(spreads.map((spread) => spread.id)).toEqual([b.id, a.id]);

    await expect(harness.content.reorderSpreads(albumId, editToken, [a.id])).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it('remove spread', async () => {
    const { harness, albumId, editToken } = await setup();
    const spread = await harness.content.addSpread(albumId, editToken, {
      layoutId: 'cover',
      data: {},
    });

    await harness.content.removeSpread(albumId, spread.id, editToken);
    expect(await harness.store.listSpreads(albumId)).toHaveLength(0);
  });
});

describe('ContentService — cartas', () => {
  it('cria carta vinculada a um spread existente', async () => {
    const { harness, albumId, editToken } = await setup();
    const spread = await harness.content.addSpread(albumId, editToken, {
      layoutId: 'letterSpread',
      data: {},
    });

    const letter = await harness.content.addLetter(albumId, editToken, {
      kind: 'LETTER',
      body: 'Querido você,',
      spreadId: spread.id,
    });

    expect(letter.spreadId).toBe(spread.id);
    expect(letter.order).toBe(0);
  });

  it('preserva a marcação de texto assistido por IA', async () => {
    const { harness, albumId, editToken } = await setup();

    const assisted = await harness.content.addLetter(albumId, editToken, {
      kind: 'DEDICATION',
      body: 'Uma dedicatória revisada.',
      aiAssisted: true,
    });
    const plain = await harness.content.addLetter(albumId, editToken, {
      kind: 'CUSTOM',
      body: 'Texto escrito à mão.',
    });

    expect(assisted.aiAssisted).toBe(true);
    expect(plain.aiAssisted).toBe(false);
  });

  it('recusa spread de outro álbum', async () => {
    const { harness, albumId, editToken } = await setup();
    const other = await createTestAlbum(harness);

    const foreign = await harness.content.addSpread(other.albumId, other.editToken, {
      layoutId: 'cover',
      data: {},
    });

    await expect(
      harness.content.addLetter(albumId, editToken, {
        kind: 'LETTER',
        body: 'Oi',
        spreadId: foreign.id,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('atualiza e remove carta', async () => {
    const { harness, albumId, editToken } = await setup();
    const letter = await harness.content.addLetter(albumId, editToken, {
      kind: 'QUOTE',
      body: 'Antes.',
    });

    const updated = await harness.content.updateLetter(albumId, letter.id, editToken, {
      body: 'Depois.',
    });
    expect(updated.body).toBe('Depois.');
    expect(updated.aiAssisted).toBe(false);

    const assisted = await harness.content.updateLetter(albumId, letter.id, editToken, {
      aiAssisted: true,
    });
    expect(assisted.aiAssisted).toBe(true);

    const editedAfterAi = await harness.content.updateLetter(albumId, letter.id, editToken, {
      body: 'Editado à mão depois da sugestão.',
    });
    expect(editedAfterAi.aiAssisted).toBe(true);

    await harness.content.removeLetter(albumId, letter.id, editToken);
    await expect(harness.content.removeLetter(albumId, letter.id, editToken)).rejects.toMatchObject(
      { status: 404 },
    );
  });
});

describe('ContentService — autorização', () => {
  it('nenhuma operação aceita token errado', async () => {
    const { harness, albumId } = await setup();
    const wrong = 'edt_errado';

    await expect(
      harness.content.addPerson(albumId, wrong, { role: 'OTHER', name: 'X' }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      harness.content.addSpread(albumId, wrong, { layoutId: 'cover', data: {} }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      harness.content.addLetter(albumId, wrong, { kind: 'QUOTE', body: 'X' }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(harness.content.reorderSpreads(albumId, wrong, ['x'])).rejects.toMatchObject({
      status: 404,
    });
  });
});
