import { z } from 'zod';

export const overrideSubscriptionSchema = z.object({
  planCode: z.enum(['FREE', 'PRO', 'ADVERTISING', 'LEAD_GEN']),
  status: z.enum(['ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED']).optional().default('ACTIVE'),
  periodEndDays: z.number().int().positive().optional().default(365),
});

export const createAdSchema = z.object({
  title: z.string().min(2, 'Title must be at least 2 characters').max(100),
  description: z.string().min(5, 'Description must be at least 5 characters').max(300),
  imageUrl: z.string().url('A valid image URL is required'),
  ctaText: z.string().min(2).max(30).default('Learn More'),
  ctaUrl: z.string().url('A valid destination URL is required'),
  category: z.string().optional(),
  companyId: z.string().uuid().optional(),
  durationDays: z.number().int().positive().default(30),
});

export const updateAdSchema = z.object({
  title: z.string().min(2).max(100).optional(),
  description: z.string().min(5).max(300).optional(),
  imageUrl: z.string().url().optional(),
  ctaText: z.string().min(2).max(30).optional(),
  ctaUrl: z.string().url().optional(),
  category: z.string().optional(),
  status: z.enum(['ACTIVE', 'PAUSED', 'EXPIRED']).optional(),
});

export const promoteUserSchema = z.object({
  email: z.string().email('Valid email address required'),
});

export const syncSubcategoryItemSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'Subcategory name cannot be empty').max(100),
  slug: z.string().trim().optional(),
  isActive: z.boolean().optional().default(true),
  isDeleted: z.boolean().optional().default(false),
});

export const syncCategoryItemSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'Category name cannot be empty').max(100),
  slug: z.string().trim().optional(),
  icon: z.string().trim().nullable().optional(),
  isActive: z.boolean().optional().default(true),
  isDeleted: z.boolean().optional().default(false),
  subcategories: z.array(syncSubcategoryItemSchema).default([]),
});

export const syncCategoriesSchema = z.object({
  categories: z.array(syncCategoryItemSchema).min(1, 'At least one category is required'),
}).superRefine((data, ctx) => {
  const seenCatNames = new Set<string>();
  data.categories.forEach((cat, catIdx) => {
    if (!cat.isDeleted) {
      const lower = cat.name.toLowerCase();
      if (seenCatNames.has(lower)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate category name: "${cat.name}"`,
          path: ['categories', catIdx, 'name'],
        });
      }
      seenCatNames.add(lower);

      const seenSubNames = new Set<string>();
      cat.subcategories.forEach((sub, subIdx) => {
        if (!sub.isDeleted) {
          const subLower = sub.name.toLowerCase();
          if (seenSubNames.has(subLower)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Duplicate subcategory "${sub.name}" inside category "${cat.name}"`,
              path: ['categories', catIdx, 'subcategories', subIdx, 'name'],
            });
          }
          seenSubNames.add(subLower);
        }
      });
    }
  });
});

export const checkCategoryReferencesSchema = z.object({
  categoryIds: z.array(z.string().uuid()).default([]),
  subcategoryIds: z.array(z.string().uuid()).default([]),
});

export type OverrideSubscriptionInput = z.infer<typeof overrideSubscriptionSchema>;
export type CreateAdInput = z.infer<typeof createAdSchema>;
export type UpdateAdInput = z.infer<typeof updateAdSchema>;
export type PromoteUserInput = z.infer<typeof promoteUserSchema>;
export type SyncCategoriesInput = z.input<typeof syncCategoriesSchema>;
export type SyncCategoriesOutput = z.output<typeof syncCategoriesSchema>;
export type CheckCategoryReferencesInput = z.infer<typeof checkCategoryReferencesSchema>;
