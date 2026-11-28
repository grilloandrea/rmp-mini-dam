import { z } from 'zod';

const statusAliases: Record<string, string> = {
  'da rivedere': 'TO_REVIEW',
  to_review: 'TO_REVIEW',
  approvata: 'APPROVED',
  approved: 'APPROVED',
  scartata: 'REJECTED',
  rejected: 'REJECTED',
};

export function normalizePhotoStatus(value: string): string {
  const normalized = value.trim().toLowerCase();
  return statusAliases[normalized] ?? normalized.toUpperCase();
}

const optionalText = z.preprocess(
  (value) =>
    typeof value === 'string' && value.trim().length > 0
      ? value.trim()
      : undefined,
  z.string().max(200).optional(),
);

const statusSchema = z.preprocess(
  (value) =>
    typeof value === 'string' && value.trim().length > 0
      ? normalizePhotoStatus(value)
      : undefined,
  z.enum(['TO_REVIEW', 'APPROVED', 'REJECTED']).optional(),
);

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});

export const photoListQuerySchema = paginationSchema.extend({
  status: statusSchema,
  tag: optionalText,
  search: optionalText,
});

export const photoExportQuerySchema = photoListQuerySchema.omit({
  page: true,
  limit: true,
});

export const updatePhotoStatusSchema = z.object({
  status: z.preprocess(
    (value) =>
      typeof value === 'string' ? normalizePhotoStatus(value) : value,
    z.enum(['TO_REVIEW', 'APPROVED', 'REJECTED']),
  ),
});

export type PhotoListQuery = z.infer<typeof photoListQuerySchema>;
export type PhotoFilterQuery = z.infer<typeof photoExportQuerySchema>;
