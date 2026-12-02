import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { requireAuth, requireAdmin } from '../../middleware/auth';
import { broadcastCategoriesUpdated } from '../../lib/socket';
import { z } from 'zod';

const router = Router();

function generateSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const createSubcategorySchema = z.object({
  name: z.string().trim().min(2, 'Subcategory name must be at least 2 characters.').max(100),
});

// GET /api/categories — Returns all active categories with active subcategories
router.get('/', async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        icon: true,
        subcategories: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
    });

    return res.status(200).json({ data: categories });
  } catch (error) {
    next(error);
  }
});

// GET /api/categories/top-sectors — Returns top active industry sectors with real database counts
router.get('/top-sectors', async (req, res, next) => {
  try {
    const limit = req.query.limit
      ? Math.min(10, Math.max(1, parseInt(req.query.limit as string, 10)))
      : 5;

    const categories = await prisma.category.findMany({
      where: { isActive: true },
      include: {
        _count: {
          select: {
            companies: true,
            products: true,
          },
        },
      },
    });

    const sorted = categories
      .map((cat) => ({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        icon: cat.icon,
        companyCount: cat._count.companies,
        productCount: cat._count.products,
      }))
      .sort((a, b) => b.companyCount + b.productCount - (a.companyCount + a.productCount))
      .slice(0, limit);

    return res.status(200).json({ data: sorted });
  } catch (error) {
    next(error);
  }
});

// POST /api/categories/:id/subcategories — Restricted to ADMIN only so official subcategory options are admin-managed
router.post('/:id/subcategories', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const categoryId = req.params.id;
    const { name } = createSubcategorySchema.parse(req.body);

    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      return res.status(404).json({ error: { message: 'Category not found', code: 'NOT_FOUND' } });
    }

    // Check if subcategory already exists
    let sub = await prisma.subcategory.findFirst({
      where: {
        categoryId,
        name: { equals: name, mode: 'insensitive' },
      },
    });

    if (!sub) {
      const baseSlug = generateSlug(name) || 'subcategory';
      let subSlug = baseSlug;
      let counter = 1;
      while (await prisma.subcategory.findFirst({ where: { categoryId, slug: subSlug } })) {
        subSlug = `${baseSlug}-${counter++}`;
      }

      sub = await prisma.subcategory.create({
        data: {
          categoryId,
          name,
          slug: subSlug,
          isActive: true,
        },
      });

      // Broadcast update across the system so other users/tabs receive it in real-time
      broadcastCategoriesUpdated();
    }

    return res.status(201).json({ data: sub });
  } catch (error) {
    next(error);
  }
});

export default router;
