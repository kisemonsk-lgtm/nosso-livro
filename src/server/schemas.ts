import { z } from 'zod';
import { WRITING_KINDS, WRITING_LENGTHS, WRITING_MAX_NOTES, WRITING_TONES } from './writing/types';

export const MAX_SETTINGS_BYTES = 32 * 1024;
export const MAX_SPREAD_BYTES = 64 * 1024;
export const MAX_LETTER_BYTES = 16 * 1024;

const idSchema = z.string().min(1).max(64);
export const slugSchema = z
  .string()
  .min(3)
  .max(48)
  .regex(/^[a-z0-9-]+$/);

function jsonObject(maxBytes: number, label: string) {
  return z
    .record(z.string(), z.unknown())
    .refine((value) => Buffer.byteLength(JSON.stringify(value), 'utf8') <= maxBytes, {
      message: `${label} excede ${Math.floor(maxBytes / 1024)} KB.`,
    });
}

export const albumCreateSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    locale: z.enum(['pt-BR', 'en', 'es']).default('pt-BR'),
    themeKey: z
      .string()
      .min(1)
      .max(32)
      .regex(/^[a-z0-9-]+$/)
      .default('papel'),
    settings: jsonObject(MAX_SETTINGS_BYTES, 'settings').optional(),
  })
  .strict();

export const albumUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(120).nullable().optional(),
    locale: z.enum(['pt-BR', 'en', 'es']).optional(),
    themeKey: z
      .string()
      .min(1)
      .max(32)
      .regex(/^[a-z0-9-]+$/)
      .optional(),
    settings: jsonObject(MAX_SETTINGS_BYTES, 'settings').optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'Nada para atualizar.' });

export const personCreateSchema = z
  .object({
    role: z.enum(['CREATOR', 'PARTNER', 'HONOREE', 'OTHER']).default('OTHER'),
    name: z.string().trim().min(1).max(80),
    relation: z.string().trim().max(60).nullable().optional(),
    order: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export const personUpdateSchema = personCreateSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'Nada para atualizar.' });

export const spreadCreateSchema = z
  .object({
    layoutId: z
      .string()
      .min(1)
      .max(48)
      .regex(/^[a-zA-Z0-9-]+$/),
    chapterId: idSchema.nullable().optional(),
    order: z.number().int().min(0).max(9999).optional(),
    locked: z.boolean().optional(),
    data: jsonObject(MAX_SPREAD_BYTES, 'data').default({}),
    printData: jsonObject(MAX_SPREAD_BYTES, 'printData').nullable().optional(),
  })
  .strict();

export const spreadUpdateSchema = z
  .object({
    layoutId: z
      .string()
      .min(1)
      .max(48)
      .regex(/^[a-zA-Z0-9-]+$/)
      .optional(),
    chapterId: idSchema.nullable().optional(),
    order: z.number().int().min(0).max(9999).optional(),
    locked: z.boolean().optional(),
    data: jsonObject(MAX_SPREAD_BYTES, 'data').optional(),
    printData: jsonObject(MAX_SPREAD_BYTES, 'printData').nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'Nada para atualizar.' });

export const reorderSchema = z
  .object({
    ids: z.array(idSchema).min(1).max(200),
  })
  .strict();

export const letterCreateSchema = z
  .object({
    kind: z
      .enum([
        'DEDICATION',
        'EPIGRAPH',
        'VOW',
        'CONTRACT',
        'OPEN_WHEN',
        'QUOTE',
        'LETTER',
        'PLAYLIST_NOTE',
        'COLOPHON',
        'CUSTOM',
      ])
      .default('CUSTOM'),
    title: z.string().trim().max(120).nullable().optional(),
    body: z.string().trim().min(1).max(5000),
    spreadId: idSchema.nullable().optional(),
    aiAssisted: z.boolean().optional(),
    order: z.number().int().min(0).max(9999).optional(),
  })
  .strict()
  .refine((value) => Buffer.byteLength(JSON.stringify(value), 'utf8') <= MAX_LETTER_BYTES, {
    message: 'Carta grande demais.',
  });

export const letterUpdateSchema = z
  .object({
    kind: z
      .enum([
        'DEDICATION',
        'EPIGRAPH',
        'VOW',
        'CONTRACT',
        'OPEN_WHEN',
        'QUOTE',
        'LETTER',
        'PLAYLIST_NOTE',
        'COLOPHON',
        'CUSTOM',
      ])
      .optional(),
    title: z.string().trim().max(120).nullable().optional(),
    body: z.string().trim().min(1).max(5000).optional(),
    spreadId: idSchema.nullable().optional(),
    aiAssisted: z.literal(true).optional(),
    order: z.number().int().min(0).max(9999).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'Nada para atualizar.' });

export const bookComposeSchema = z
  .object({
    seed: z.string().trim().min(1).max(64).optional(),
    replace: z.boolean().default(false),
    retrospective: z.boolean().default(false),
    maxSpreads: z.number().int().min(1).max(200).optional(),
  })
  .strict();

const clipSchema = {
  startMs: z
    .number()
    .int()
    .min(0)
    .max(24 * 60 * 60 * 1000)
    .default(0),
  endMs: z
    .number()
    .int()
    .min(1)
    .max(24 * 60 * 60 * 1000)
    .optional(),
  gainDb: z.number().min(-24).max(12).default(0),
  fadeInMs: z.number().int().min(0).max(10_000).default(1200),
  fadeOutMs: z.number().int().min(0).max(10_000).default(2000),
};

export const albumTrackAddSchema = z
  .object({
    trackId: idSchema.optional(),
    assetId: idSchema.optional(),
    title: z.string().trim().min(1).max(120).optional(),
    artist: z.string().trim().min(1).max(120).optional(),
    rightsConfirmed: z.literal(true).optional(),
    ...clipSchema,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (Boolean(value.trackId) === Boolean(value.assetId)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Informe trackId ou assetId, nunca os dois.',
        path: ['trackId'],
      });
    }

    if (value.assetId && !value.title) {
      ctx.addIssue({
        code: 'custom',
        message: 'Dê um nome ao áudio enviado.',
        path: ['title'],
      });
    }

    if (value.assetId && value.rightsConfirmed !== true) {
      ctx.addIssue({
        code: 'custom',
        message: 'Confirme que você tem direito de usar este áudio.',
        path: ['rightsConfirmed'],
      });
    }

    if (value.endMs !== undefined && value.endMs - value.startMs > 30_000) {
      ctx.addIssue({
        code: 'custom',
        message: 'O trecho pode ter no máximo 30 s.',
        path: ['endMs'],
      });
    }
  });

export const albumTrackUpdateSchema = z
  .object({
    startMs: z
      .number()
      .int()
      .min(0)
      .max(24 * 60 * 60 * 1000)
      .optional(),
    endMs: z
      .number()
      .int()
      .min(1)
      .max(24 * 60 * 60 * 1000)
      .optional(),
    gainDb: z.number().min(-24).max(12).optional(),
    fadeInMs: z.number().int().min(0).max(10_000).optional(),
    fadeOutMs: z.number().int().min(0).max(10_000).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const musicReorderSchema = z
  .object({
    ids: z.array(idSchema).min(1).max(20),
  })
  .strict();

export const draftPutSchema = z
  .object({
    payload: jsonObject(128 * 1024, 'payload'),
    revision: z.number().int().min(0),
  })
  .strict();

export const assetPresignSchema = z
  .object({
    albumId: idSchema,
    kind: z.enum(['IMAGE', 'AUDIO']),
    mime: z.string().min(3).max(100),
    bytes: z
      .number()
      .int()
      .positive()
      .max(50 * 1024 * 1024),
    filename: z.string().trim().max(200).optional(),
  })
  .strict();

export const assetCommitSchema = z
  .object({
    checksum: z
      .string()
      .regex(/^[a-f0-9]{64}$/i)
      .optional(),
  })
  .strict();

export const writingRequestSchema = z
  .object({
    kind: z.enum(WRITING_KINDS).default('LETTER'),
    tone: z.enum(WRITING_TONES).default('afetuoso'),
    length: z.enum(WRITING_LENGTHS).default('medio'),
    notes: z.string().trim().min(1).max(WRITING_MAX_NOTES),
    recipient: z.string().trim().max(80).optional(),
    signature: z.string().trim().max(80).optional(),
  })
  .strict();

export const REPORT_REASONS = ['PRIVACY', 'HARASSMENT', 'COPYRIGHT', 'OTHER'] as const;
export const REPORT_RESOLUTION_STATUSES = ['REVIEWING', 'ACTIONED', 'DISMISSED'] as const;

export const reportCreateSchema = z
  .object({
    reason: z.enum(REPORT_REASONS),
    details: z.string().trim().max(2000).optional(),
  })
  .strict();

export const reportUpdateSchema = z
  .object({
    status: z.enum(REPORT_RESOLUTION_STATUSES),
    resolutionNote: z.string().trim().max(1000).nullable().optional(),
    unpublish: z.boolean().default(false),
  })
  .strict();

export const purgeAlbumSchema = z
  .object({
    confirmSlug: z.string().trim().min(1).max(48),
  })
  .strict();

export const retentionRunSchema = z
  .object({
    dryRun: z.boolean().default(false),
  })
  .strict();

export type AlbumCreateInput = z.infer<typeof albumCreateSchema>;
export type AlbumUpdateInput = z.infer<typeof albumUpdateSchema>;
export type PersonCreateInput = z.infer<typeof personCreateSchema>;
export type PersonUpdateInput = z.infer<typeof personUpdateSchema>;
export type SpreadCreateInput = z.infer<typeof spreadCreateSchema>;
export type SpreadUpdateInput = z.infer<typeof spreadUpdateSchema>;
export type ReorderInput = z.infer<typeof reorderSchema>;
export type LetterCreateInput = z.infer<typeof letterCreateSchema>;
export type LetterUpdateInput = z.infer<typeof letterUpdateSchema>;
export type BookComposeInput = z.input<typeof bookComposeSchema>;
export type AlbumTrackAddInput = z.input<typeof albumTrackAddSchema>;
export type AlbumTrackUpdateInput = z.infer<typeof albumTrackUpdateSchema>;
export type MusicReorderInput = z.infer<typeof musicReorderSchema>;
export type DraftPutInput = z.infer<typeof draftPutSchema>;
export type AssetPresignInput = z.infer<typeof assetPresignSchema>;
export type AssetCommitInput = z.infer<typeof assetCommitSchema>;
export type WritingRequestInput = z.infer<typeof writingRequestSchema>;
