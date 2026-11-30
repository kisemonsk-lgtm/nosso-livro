import type { WizardView } from '@/server/services/wizard-service';

export interface Credentials {
  albumId: string;
  editToken: string;
}

export type MessageTone = 'info' | 'success' | 'danger';

export interface UiMessage {
  tone: MessageTone;
  text: string;
}

export interface WizardResponse {
  wizard: WizardView;
}

export interface ApiErrorPayload {
  error?: string;
  message?: string;
  details?: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const STORAGE_KEY = 'nosso-livro:wizard:v1';
const HASH_PREFIX = '#editar=';

export function wizardPath(credentials: Credentials, suffix = ''): string {
  return `/api/v1/albums/${encodeURIComponent(credentials.albumId)}/wizard${suffix}`;
}

export function albumPath(credentials: Credentials, suffix = ''): string {
  return `/api/v1/albums/${encodeURIComponent(credentials.albumId)}${suffix}`;
}

export async function api<T>(
  credentials: Credentials | null,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);

  if (init.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  if (credentials) {
    headers.set('authorization', `Bearer ${credentials.editToken}`);
  }

  const response = await fetch(path, {
    ...init,
    headers,
    cache: 'no-store',
  });

  if (!response.ok) {
    let payload: ApiErrorPayload = {};
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      payload = {};
    }

    throw new ApiError(
      response.status,
      payload.error ?? 'request_failed',
      payload.message ?? `Erro ${response.status}.`,
      payload.details,
    );
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function editPath(credentials: Credentials): string {
  return `/criar#editar=${encodeURIComponent(`${credentials.albumId}.${credentials.editToken}`)}`;
}

export function absoluteEditLink(credentials: Credentials): string {
  const path = editPath(credentials);
  return typeof window === 'undefined' ? path : new URL(path, window.location.origin).toString();
}

export function parseEditLink(value: string): Credentials | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  const hashIndex = candidate.indexOf(HASH_PREFIX);
  if (hashIndex >= 0) {
    candidate = candidate.slice(hashIndex + HASH_PREFIX.length);
  } else if (candidate.startsWith('editar=')) {
    candidate = candidate.slice('editar='.length);
  }

  try {
    candidate = decodeURIComponent(candidate);
  } catch {
    return null;
  }

  const dot = candidate.indexOf('.');
  if (dot <= 0 || dot === candidate.length - 1) return null;

  const albumId = candidate.slice(0, dot).trim();
  const editToken = candidate.slice(dot + 1).trim();

  if (!albumId || !editToken.startsWith('edt_')) return null;
  return { albumId, editToken };
}

export function readStoredCredentials(): Credentials | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Credentials>;
    if (typeof parsed.albumId !== 'string' || typeof parsed.editToken !== 'string') return null;
    if (!parsed.albumId || !parsed.editToken.startsWith('edt_')) return null;
    return { albumId: parsed.albumId, editToken: parsed.editToken };
  } catch {
    return null;
  }
}

export function storeCredentials(credentials: Credentials): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(credentials));
  } catch {
    // sessionStorage pode estar bloqueado; o fluxo continua em memória.
  }
}

export function clearStoredCredentials(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // nada a fazer
  }
}

export function hashCredentialsFromLocation(): Credentials | null {
  if (typeof window === 'undefined') return null;
  return parseEditLink(window.location.hash);
}

export function clearLocationHash(): void {
  if (typeof window === 'undefined') return;
  if (!window.location.hash) return;
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
}
