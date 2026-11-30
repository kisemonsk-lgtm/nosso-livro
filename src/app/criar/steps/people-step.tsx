'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Field, Input, Select } from '@/components/ui';
import type { PersonRole } from '@/server/domain';
import { albumPath, api } from '../api';
import type { StepProps } from '../step-props';
import styles from '../wizard.module.css';

const ROLE_LABEL: Record<PersonRole, string> = {
  CREATOR: 'Criador(a)',
  PARTNER: 'Parceiro(a)',
  HONOREE: 'Homenageado(a)',
  OTHER: 'Outra pessoa',
};

const ROLES: PersonRole[] = ['CREATOR', 'PARTNER', 'HONOREE', 'OTHER'];

export function PeopleStep({ credentials, wizard, refresh, notify }: StepProps) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<PersonRole>('CREATOR');
  const [relation, setRelation] = useState('');
  const [busy, setBusy] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const step = wizard.state.steps.find((entry) => entry.id === 'people');
  const blocker = step?.blockers[0];

  async function add() {
    const trimmed = name.trim();
    if (!trimmed) {
      notify({ tone: 'danger', text: 'Informe o nome da pessoa.' });
      return;
    }

    setBusy(true);
    try {
      await api(credentials, albumPath(credentials, '/people'), {
        method: 'POST',
        body: JSON.stringify({
          name: trimmed,
          role,
          relation: relation.trim() || null,
        }),
      });
      setName('');
      setRelation('');
      await refresh();
      notify({ tone: 'success', text: `${trimmed} entrou na história.` });
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível adicionar a pessoa.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function remove(personId: string, personName: string) {
    setRemovingId(personId);
    try {
      await api(credentials, albumPath(credentials, `/people/${encodeURIComponent(personId)}`), {
        method: 'DELETE',
      });
      await refresh();
      notify({ tone: 'success', text: `${personName} saiu da história.` });
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível remover a pessoa.',
      });
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div>
      {blocker ? (
        <Alert tone="warning" title="Falta alguém">
          {blocker.message}
        </Alert>
      ) : null}

      <section className={styles.panel} aria-labelledby="people-list">
        <div className={styles.panelHead}>
          <div>
            <h3 id="people-list" className={styles.panelTitle}>
              Pessoas do livro
            </h3>
            <p className={styles.panelHint}>
              Pessoas não são contas: são apenas nomes e papéis dentro desta história.
            </p>
          </div>
          <Badge tone="neutral">
            {wizard.people.length} {wizard.people.length === 1 ? 'pessoa' : 'pessoas'}
          </Badge>
        </div>

        {wizard.people.length === 0 ? (
          <p className={styles.empty}>
            Nenhuma pessoa ainda. Comece por você e por quem vai receber o livro.
          </p>
        ) : (
          <ul className={styles.list}>
            {wizard.people.map((person) => (
              <li key={person.id} className={styles.listItem}>
                <div className={styles.itemMain}>
                  <p className={styles.itemTitle}>{person.name}</p>
                  <p className={styles.itemMeta}>
                    {ROLE_LABEL[person.role]}
                    {person.relation ? ` · ${person.relation}` : ''}
                  </p>
                </div>
                <div className={styles.itemActions}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => remove(person.id, person.name)}
                    loading={removingId === person.id}
                    disabled={removingId !== null}
                  >
                    Remover
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="people-add">
        <div className={styles.panelHead}>
          <div>
            <h3 id="people-add" className={styles.panelTitle}>
              Adicionar pessoa
            </h3>
            <p className={styles.panelHint}>
              Use o papel para orientar a dedicatória e a retrospectiva.
            </p>
          </div>
        </div>

        <div className={styles.grid3}>
          <Field id="person-name" label="Nome" required>
            <Input
              id="person-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              placeholder="Ana"
              autoComplete="off"
            />
          </Field>
          <Field id="person-role" label="Papel">
            <Select
              id="person-role"
              value={role}
              onChange={(event) => setRole(event.target.value as PersonRole)}
            >
              {ROLES.map((value) => (
                <option key={value} value={value}>
                  {ROLE_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="person-relation" label="Relação" hint="Opcional: mãe, amiga, amor…">
            <Input
              id="person-relation"
              value={relation}
              onChange={(event) => setRelation(event.target.value)}
              maxLength={60}
              placeholder="minha mãe"
              autoComplete="off"
            />
          </Field>
        </div>

        <div className={styles.actions}>
          <Button type="button" onClick={add} loading={busy} disabled={busy}>
            Adicionar pessoa
          </Button>
        </div>
      </section>
    </div>
  );
}
