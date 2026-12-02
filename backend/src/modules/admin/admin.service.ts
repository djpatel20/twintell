import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/error-handler';
import {
  OverrideSubscriptionInput,
  CreateAdInput,
  UpdateAdInput,
  SyncCategoriesInput,
  CheckCategoryReferencesInput,
  syncCategoriesSchema,
} from './admin.schema';

export async function getAdminStats() {
  const [
    totalCompanies,
    totalUsers,
    totalPosts,
    totalProducts,
    activeAds,
    subscriptions,
  ] = await Promise.all([
    prisma.company.count(),
    prisma.user.count(),
    prisma.post.count(),
    prisma.product.count(),
    prisma.sponsoredAd.count({ where: { status: 'ACTIVE' } }),
    prisma.subscription.findMany({
      include: {
        plan: {
          select: { code: true, name: true, priceYearly: true },
        },
      },
    }),
  ]);

  const planBreakdown = {
    FREE: 0,
    PRO: 0,
    ADVERTISING: 0,
    LEAD_GEN: 0,
  };

  let activePaidSubscriptions = 0;
  let estimatedAnnualRevenue = 0;

  for (const sub of subscriptions) {
    const code = sub.plan.code as keyof typeof planBreakdown;
    if (planBreakdown[code] !== undefined) {
      planBreakdown[code]++;
    }
    if (code !== 'FREE' && sub.status === 'ACTIVE') {
      activePaidSubscriptions++;
      estimatedAnnualRevenue += Number(sub.plan.priceYearly) || 0;
    }
  }

  return {
    totalCompanies,
    totalUsers,
    totalPosts,
    totalProducts,
    activePaidSubscriptions,
    activeAds,
    estimatedAnnualRevenue,
    planBreakdown,
  };
}

export async function getCompaniesWithSubscriptions(params: {
  page?: number;
  limit?: number;
  search?: string;
  planCode?: string;
}) {
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(50, Math.max(1, params.limit || 15));
  const skip = (page - 1) * limit;

  const where: any = {};

  if (params.search) {
    where.OR = [
      { name: { contains: params.search, mode: 'insensitive' } },
      { city: { contains: params.search, mode: 'insensitive' } },
      { user: { email: { contains: params.search, mode: 'insensitive' } } },
    ];
  }

  if (params.planCode) {
    where.subscription = {
      plan: { code: params.planCode },
    };
  }

  const [total, companies] = await Promise.all([
    prisma.company.count({ where }),
    prisma.company.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        subscription: {
          include: {
            plan: true,
          },
        },
        _count: {
          select: {
            posts: true,
            products: true,
            followers: true,
            inquiries: true,
          },
        },
      },
    }),
  ]);

  // Calculate monthly post allowance usage
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const enrichedCompanies = await Promise.all(
    companies.map(async (comp) => {
      const postsThisMonth = await prisma.post.count({
        where: {
          companyId: comp.id,
          createdAt: { gte: startOfMonth },
        },
      });

      return {
        id: comp.id,
        name: comp.name,
        slug: comp.slug,
        logoUrl: comp.logoUrl,
        city: comp.city,
        state: comp.state,
        businessType: comp.businessType,
        verified: comp.verified,
        createdAt: comp.createdAt,
        owner: comp.user,
        stats: {
          totalPosts: comp._count.posts,
          postsThisMonth,
          totalProducts: comp._count.products,
          followers: comp._count.followers,
          inquiries: comp._count.inquiries,
        },
        subscription: comp.subscription
          ? {
              id: comp.subscription.id,
              status: comp.subscription.status,
              currentPeriodStart: comp.subscription.currentPeriodStart,
              currentPeriodEnd: comp.subscription.currentPeriodEnd,
              plan: {
                id: comp.subscription.plan.id,
                code: comp.subscription.plan.code,
                name: comp.subscription.plan.name,
                priceYearly: Number(comp.subscription.plan.priceYearly),
                postsPerMonth: comp.subscription.plan.postsPerMonth,
                productsLimit: comp.subscription.plan.productsLimit,
              },
            }
          : null,
      };
    })
  );

  return {
    data: enrichedCompanies,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function overrideCompanySubscription(
  companyId: string,
  input: OverrideSubscriptionInput
) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
  });

  if (!company) {
    throw new AppError('Company not found', 404, 'NOT_FOUND');
  }

  const targetPlan = await prisma.plan.findUnique({
    where: { code: input.planCode },
  });

  if (!targetPlan) {
    throw new AppError(`Target plan "${input.planCode}" does not exist`, 404, 'PLAN_NOT_FOUND');
  }

  const periodEnd = new Date(Date.now() + (input.periodEndDays || 365) * 86400 * 1000);

  const updatedSubscription = await prisma.subscription.upsert({
    where: { companyId },
    update: {
      planId: targetPlan.id,
      status: input.status,
      currentPeriodStart: new Date(),
      currentPeriodEnd: periodEnd,
      updatedAt: new Date(),
    },
    create: {
      companyId,
      planId: targetPlan.id,
      status: input.status,
      currentPeriodStart: new Date(),
      currentPeriodEnd: periodEnd,
    },
    include: {
      plan: true,
    },
  });

  return {
    message: `Subscription successfully updated to ${targetPlan.name} for company ${company.name}`,
    subscription: updatedSubscription,
  };
}

export async function toggleCompanyVerification(companyId: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, name: true, verified: true },
  });

  if (!company) {
    throw new AppError('Company not found', 404, 'NOT_FOUND');
  }

  const updated = await prisma.company.update({
    where: { id: companyId },
    data: { verified: !company.verified },
    select: { id: true, name: true, verified: true },
  });

  return {
    message: `Verification status updated for ${updated.name}`,
    company: updated,
  };
}

// ---------- In-Feed Advertising Engine ----------

export async function getAdminAds(params?: { status?: string }) {
  const where: any = {};
  if (params?.status) {
    where.status = params.status;
  }

  const ads = await prisma.sponsoredAd.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      company: {
        select: { id: true, name: true, logoUrl: true, slug: true },
      },
    },
  });

  return ads;
}

export async function createAdminAd(input: CreateAdInput) {
  if (input.companyId) {
    const company = await prisma.company.findUnique({
      where: { id: input.companyId },
      include: { subscription: { include: { plan: true } } },
    });

    if (company) {
      const planCode = company.subscription?.plan?.code;
      if (planCode !== 'ADVERTISING') {
        throw new AppError(
          `Ad campaigns are restricted to companies on the Ad Plan. ${company.name} is currently on ${company.subscription?.plan?.name || 'Free Plan'}.`,
          403,
          'PLAN_RESTRICTION'
        );
      }

      // Enforce 12 ad campaigns per year
      const periodStart = company.subscription?.currentPeriodStart || new Date(new Date().getFullYear(), 0, 1);
      const campaignCount = await prisma.sponsoredAd.count({
        where: {
          companyId: input.companyId,
          createdAt: { gte: periodStart },
        },
      });

      if (campaignCount >= 12) {
        throw new AppError(
          `Annual ad campaign limit of 12 reached for ${company.name}.`,
          403,
          'AD_CAMPAIGN_LIMIT_REACHED'
        );
      }
    }
  }

  const endDate = new Date(Date.now() + input.durationDays * 86400 * 1000);

  const ad = await prisma.sponsoredAd.create({
    data: {
      title: input.title,
      description: input.description,
      imageUrl: input.imageUrl,
      ctaText: input.ctaText,
      ctaUrl: input.ctaUrl,
      category: input.category || null,
      companyId: input.companyId || null,
      status: 'ACTIVE',
      startDate: new Date(),
      endDate,
    },
    include: {
      company: {
        select: { id: true, name: true, logoUrl: true, slug: true },
      },
    },
  });

  return ad;
}

export async function updateAdminAd(adId: string, input: UpdateAdInput) {
  const existing = await prisma.sponsoredAd.findUnique({
    where: { id: adId },
  });

  if (!existing) {
    throw new AppError('Sponsored ad not found', 404, 'NOT_FOUND');
  }

  const updated = await prisma.sponsoredAd.update({
    where: { id: adId },
    data: input,
    include: {
      company: {
        select: { id: true, name: true, logoUrl: true, slug: true },
      },
    },
  });

  return updated;
}

export async function deleteAdminAd(adId: string) {
  const existing = await prisma.sponsoredAd.findUnique({
    where: { id: adId },
  });

  if (!existing) {
    throw new AppError('Sponsored ad not found', 404, 'NOT_FOUND');
  }

  await prisma.sponsoredAd.delete({
    where: { id: adId },
  });

  return { message: 'Sponsored ad successfully deleted' };
}

// ---------- Content Moderation (Posts & Products) ----------

export async function getAdminPosts(params: { page?: number; limit?: number; search?: string }) {
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(50, Math.max(1, params.limit || 15));
  const skip = (page - 1) * limit;

  const where: any = {};
  if (params.search) {
    where.OR = [
      { content: { contains: params.search, mode: 'insensitive' } },
      { company: { name: { contains: params.search, mode: 'insensitive' } } },
    ];
  }

  const [total, posts] = await Promise.all([
    prisma.post.count({ where }),
    prisma.post.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        company: {
          select: { id: true, name: true, slug: true, logoUrl: true },
        },
      },
    }),
  ]);

  return {
    data: posts,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function deleteAdminPost(postId: string) {
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) throw new AppError('Post not found', 404, 'NOT_FOUND');
  await prisma.post.delete({ where: { id: postId } });
  return { message: 'Post successfully removed by administrator.' };
}

export async function getAdminProducts(params: { page?: number; limit?: number; search?: string }) {
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(50, Math.max(1, params.limit || 15));
  const skip = (page - 1) * limit;

  const where: any = {};
  if (params.search) {
    where.OR = [
      { title: { contains: params.search, mode: 'insensitive' } },
      { description: { contains: params.search, mode: 'insensitive' } },
      { company: { name: { contains: params.search, mode: 'insensitive' } } },
    ];
  }

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        company: {
          select: { id: true, name: true, slug: true, logoUrl: true },
        },
        category: {
          select: { id: true, name: true },
        },
      },
    }),
  ]);

  return {
    data: products,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function deleteAdminProduct(productId: string) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');
  await prisma.product.delete({ where: { id: productId } });
  return { message: 'Product successfully removed by administrator.' };
}

// ---------- Promote User to Admin ----------

export async function promoteUserToAdmin(email: string) {
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new AppError(`User with email "${email}" not found. User must register first.`, 404, 'NOT_FOUND');
  }

  const updated = await prisma.user.update({
    where: { email },
    data: { role: 'ADMIN' },
    select: { id: true, name: true, email: true, role: true },
  });

  return {
    message: `User ${updated.name} (${updated.email}) is now an ADMIN.`,
    user: updated,
  };
}

// ---------- Dynamic Category & Subcategory Management ----------

function generateSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function getAdminCategoriesWithSubcategories() {
  const categories = await prisma.category.findMany({
    orderBy: { name: 'asc' },
    include: {
      subcategories: {
        orderBy: { name: 'asc' },
        include: {
          _count: {
            select: { products: true, companies: true },
          },
        },
      },
      _count: {
        select: {
          companies: true,
          products: true,
          posts: true,
        },
      },
    },
  });

  return {
    data: categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      icon: cat.icon,
      isActive: cat.isActive,
      stats: {
        companiesCount: cat._count.companies,
        productsCount: cat._count.products,
        postsCount: cat._count.posts,
        totalReferences: cat._count.companies + cat._count.products + cat._count.posts,
      },
      subcategories: cat.subcategories.map((sub) => ({
        id: sub.id,
        categoryId: sub.categoryId,
        name: sub.name,
        slug: sub.slug,
        isActive: sub.isActive,
        productsCount: sub._count.products,
        companiesCount: sub._count.companies,
        totalReferences: sub._count.products + sub._count.companies,
      })),
    })),
  };
}

export async function checkCategoryReferences(input: CheckCategoryReferencesInput) {
  const { categoryIds, subcategoryIds } = input;

  const [categories, subcategories] = await Promise.all([
    categoryIds.length > 0
      ? prisma.category.findMany({
          where: { id: { in: categoryIds } },
          select: {
            id: true,
            name: true,
            _count: {
              select: {
                companies: true,
                products: true,
                posts: true,
              },
            },
          },
        })
      : [],
    subcategoryIds.length > 0
      ? prisma.subcategory.findMany({
          where: { id: { in: subcategoryIds } },
          select: {
            id: true,
            name: true,
            _count: {
              select: {
                products: true,
                companies: true,
              },
            },
          },
        })
      : [],
  ]);

  return {
    categories: categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      productsCount: cat._count.products,
      companiesCount: cat._count.companies,
      postsCount: cat._count.posts,
      hasReferences: cat._count.products + cat._count.companies + cat._count.posts > 0,
    })),
    subcategories: subcategories.map((sub) => ({
      id: sub.id,
      name: sub.name,
      productsCount: sub._count.products,
      companiesCount: sub._count.companies,
      hasReferences: sub._count.products + sub._count.companies > 0,
    })),
  };
}

export async function syncCategoriesStructure(input: SyncCategoriesInput) {
  const parsed = syncCategoriesSchema.parse(input);
  const syncResult = await prisma.$transaction(async (tx) => {
    let addedCats = 0;
    let updatedCats = 0;
    let deactivatedCats = 0;
    let addedSubs = 0;
    let updatedSubs = 0;
    let deactivatedSubs = 0;

    const existingCats = await tx.category.findMany({
      include: {
        subcategories: true,
        _count: {
          select: { companies: true, products: true, posts: true },
        },
      },
    });

    const existingCatMap = new Map(existingCats.map((c) => [c.id, c]));
    const submittedCatIds = new Set<string>();

    for (const catInput of parsed.categories) {
      const isDeleted = Boolean(catInput.isDeleted);
      const catName = catInput.name.trim();
      let catSlug = catInput.slug?.trim() || generateSlug(catName);

      if (catInput.id && existingCatMap.has(catInput.id)) {
        submittedCatIds.add(catInput.id);
        const existingCat = existingCatMap.get(catInput.id)!;
        const refCount = existingCat._count.companies + existingCat._count.products + existingCat._count.posts;

        if (isDeleted) {
          if (refCount > 0) {
            // Safe deactivation
            await tx.category.update({
              where: { id: catInput.id },
              data: { isActive: false },
            });
            await tx.subcategory.updateMany({
              where: { categoryId: catInput.id },
              data: { isActive: false },
            });
            deactivatedCats++;
          } else {
            await tx.category.delete({
              where: { id: catInput.id },
            });
            deactivatedCats++;
          }
          continue;
        }

        // Check if name changed and create clean slug if needed
        if (existingCat.name !== catName && (!catInput.slug || existingCat.slug === catSlug)) {
          catSlug = generateSlug(catName);
          const conflict = await tx.category.findFirst({
            where: { slug: catSlug, id: { not: catInput.id } },
          });
          if (conflict) {
            catSlug = `${catSlug}-${catInput.id.slice(0, 4)}`;
          }
        }

        const needsCatUpdate =
          existingCat.name !== catName ||
          existingCat.slug !== catSlug ||
          (existingCat.icon || null) !== (catInput.icon || null) ||
          existingCat.isActive !== (catInput.isActive !== false);

        let targetCatId = catInput.id;
        if (needsCatUpdate) {
          const updatedCat = await tx.category.update({
            where: { id: catInput.id },
            data: {
              name: catName,
              slug: catSlug,
              icon: catInput.icon || null,
              isActive: catInput.isActive !== false,
            },
          });
          targetCatId = targetCatId;
          updatedCats++;
        }

        // Process subcategories
        const existingSubMap = new Map(existingCat.subcategories.map((s) => [s.id, s]));
        const submittedSubIds = new Set<string>();

        for (const subInput of catInput.subcategories) {
          const subDeleted = Boolean(subInput.isDeleted);
          const subName = subInput.name.trim();
          let subSlug = subInput.slug?.trim() || generateSlug(subName);

          if (subInput.id && existingSubMap.has(subInput.id)) {
            submittedSubIds.add(subInput.id);
            const [prodRef, compRef] = await Promise.all([
              tx.product.count({ where: { subcategoryId: subInput.id } }),
              tx.company.count({ where: { subcategoryId: subInput.id } }),
            ]);
            const subRef = prodRef + compRef;

            if (subDeleted) {
              if (subRef > 0) {
                await tx.subcategory.update({
                  where: { id: subInput.id },
                  data: { isActive: false },
                });
                deactivatedSubs++;
              } else {
                await tx.subcategory.delete({
                  where: { id: subInput.id },
                });
                deactivatedSubs++;
              }
              continue;
            }

            if (existingSubMap.get(subInput.id)!.name !== subName && (!subInput.slug || existingSubMap.get(subInput.id)!.slug === subSlug)) {
              subSlug = generateSlug(subName);
              const subConflict = await tx.subcategory.findFirst({
                where: { categoryId: targetCatId, slug: subSlug, id: { not: subInput.id } },
              });
              if (subConflict) {
                subSlug = `${subSlug}-${subInput.id.slice(0, 4)}`;
              }
            }

            const existingSub = existingSubMap.get(subInput.id)!;
            const needsSubUpdate =
              existingSub.name !== subName ||
              existingSub.slug !== subSlug ||
              existingSub.isActive !== (subInput.isActive !== false);

            if (needsSubUpdate) {
              await tx.subcategory.update({
                where: { id: subInput.id },
                data: {
                  name: subName,
                  slug: subSlug,
                  isActive: subInput.isActive !== false,
                },
              });
              updatedSubs++;
            }
          } else if (!subDeleted) {
            // New subcategory
            const subConflict = await tx.subcategory.findFirst({
              where: { categoryId: targetCatId, slug: subSlug },
            });
            if (subConflict) {
              subSlug = `${subSlug}-${Math.random().toString(36).substring(2, 6)}`;
            }

            await tx.subcategory.create({
              data: {
                categoryId: targetCatId,
                name: subName,
                slug: subSlug,
                isActive: subInput.isActive !== false,
              },
            });
            addedSubs++;
          }
        }

        // Clean up or deactivate removed subcategories
        for (const [subId] of existingSubMap) {
          if (!submittedSubIds.has(subId)) {
            const [prodRef, compRef] = await Promise.all([
              tx.product.count({ where: { subcategoryId: subId } }),
              tx.company.count({ where: { subcategoryId: subId } }),
            ]);
            const subRef = prodRef + compRef;
            if (subRef > 0) {
              await tx.subcategory.update({
                where: { id: subId },
                data: { isActive: false },
              });
              deactivatedSubs++;
            } else {
              await tx.subcategory.delete({
                where: { id: subId },
              });
              deactivatedSubs++;
            }
          }
        }
      } else if (!isDeleted) {
        // Completely New Category
        let catSlugCandidate = catSlug;
        const slugExists = await tx.category.findUnique({ where: { slug: catSlugCandidate } });
        if (slugExists) {
          catSlugCandidate = `${catSlugCandidate}-${Math.random().toString(36).substring(2, 6)}`;
        }

        const newCat = await tx.category.create({
          data: {
            name: catName,
            slug: catSlugCandidate,
            icon: catInput.icon || null,
            isActive: catInput.isActive !== false,
          },
        });
        addedCats++;

        for (const subInput of catInput.subcategories) {
          if (!subInput.isDeleted) {
            const subName = subInput.name.trim();
            let subSlug = subInput.slug?.trim() || generateSlug(subName);
            const subConflict = await tx.subcategory.findFirst({
              where: { categoryId: newCat.id, slug: subSlug },
            });
            if (subConflict) {
              subSlug = `${subSlug}-${Math.random().toString(36).substring(2, 6)}`;
            }

            await tx.subcategory.create({
              data: {
                categoryId: newCat.id,
                name: subName,
                slug: subSlug,
                isActive: subInput.isActive !== false,
              },
            });
            addedSubs++;
          }
        }
      }
    }

    // Categories in DB that were omitted from input
    for (const [catId, existingCat] of existingCatMap) {
      if (!submittedCatIds.has(catId)) {
        const refCount = existingCat._count.companies + existingCat._count.products + existingCat._count.posts;
        if (refCount > 0) {
          await tx.category.update({
            where: { id: catId },
            data: { isActive: false },
          });
          await tx.subcategory.updateMany({
            where: { categoryId: catId },
            data: { isActive: false },
          });
          deactivatedCats++;
        } else {
          await tx.category.delete({
            where: { id: catId },
          });
          deactivatedCats++;
        }
      }
    }

    return {
      message: 'Categories and subcategories synchronized successfully.',
      summary: {
        addedCategories: addedCats,
        updatedCategories: updatedCats,
        deactivatedCategories: deactivatedCats,
        addedSubcategories: addedSubs,
        updatedSubcategories: updatedSubs,
        deactivatedSubcategories: deactivatedSubs,
      },
    };
  }, { maxWait: 15000, timeout: 60000 });

  // Fetch the fresh category tree after transaction commit to return to caller & real-time sockets
  const freshCategories = await getAdminCategoriesWithSubcategories();

  return {
    ...syncResult,
    categories: freshCategories.data,
  };
}
