'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api-client';
import { Category } from '../../types';
import { AppShell } from '../../components/layout/AppShell';
import { CompanyCard, DirectoryCompany } from '../../components/companies/CompanyCard';
import { TopicChip } from '../../components/ui/TopicChip';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  Building2,
  Search,
  MapPin,
  X,
  Loader2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

function DirectoryContent() {
  const searchParams = useSearchParams();
  const urlCategory = searchParams.get('category');

  const [selectedCategory, setSelectedCategory] = useState<string>(urlCategory || 'ALL');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('ALL');
  const [cityInput, setCityInput] = useState<string>('');
  const [activeCity, setActiveCity] = useState<string>('');
  const bottomSentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (urlCategory) {
      setSelectedCategory(urlCategory);
      setSelectedSubcategory('ALL');
    }
  }, [urlCategory]);

  // 1. Fetch Categories for filter chips
  const { data: categoriesData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ data: Category[] }>('/api/categories'),
    staleTime: 5 * 60 * 1000,
  });

  const categories = categoriesData?.data || [];
  const activeCategoryObj = categories.find(
    (c) => c.slug === selectedCategory || c.id === selectedCategory
  );
  const availableSubcategories = activeCategoryObj?.subcategories || [];

  // 2. Fetch Directory Companies with Infinite Scroll and Caching
  const {
    data,
    isLoading,
    isError,
    error,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: ['directory-companies', selectedCategory, selectedSubcategory, activeCity],
    queryFn: async ({ pageParam }) => {
      const params: Record<string, any> = {};
      if (selectedCategory !== 'ALL') {
        params.category = selectedCategory;
      }
      if (selectedSubcategory !== 'ALL') {
        params.subcategory = selectedSubcategory;
      }
      if (activeCity) {
        params.city = activeCity;
      }
      if (pageParam) {
        params.cursor = pageParam;
      }
      return api.get<{ data: DirectoryCompany[]; nextCursor: string | null }>('/api/companies', params);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor || undefined,
    staleTime: 60 * 1000, // 60s freshness
    gcTime: 10 * 60 * 1000, // 10 minutes cache retention
    refetchOnWindowFocus: false,
  });

  // IntersectionObserver for auto-triggering next page when user scrolls near the bottom
  useEffect(() => {
    const sentinel = bottomSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry.isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      {
        rootMargin: '250px',
        threshold: 0.05,
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Deduplicate companies across pages by ID to guarantee unique React keys
  const allCompanies = Array.from(
    new Map((data?.pages.flatMap((page) => page.data) ?? []).map((c) => [c.id, c])).values()
  );

  const handleCitySearch = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveCity(cityInput.trim());
  };

  const handleClearCity = () => {
    setCityInput('');
    setActiveCity('');
  };

  return (
    <AppShell contentMaxWidth="wide">
      <div className="space-y-6">
        {/* Header Hero Banner */}
        <div className="bg-gradient-to-r from-primary-600 to-primary-800 rounded-card p-6 sm:p-8 text-white shadow-soft">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-white text-xs font-semibold backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5 text-primary-200" />
              <span>Verified Indian B2B Network</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Verified Business Directory
            </h1>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              Discover, connect, and collaborate with verified manufacturers, industrial suppliers, wholesalers, and exporters across India.
            </p>
          </div>

          {/* Search Bar for City */}
          <form onSubmit={handleCitySearch} className="mt-6 flex items-center gap-2 max-w-md">
            <div className="relative flex-1">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                placeholder="Filter by city (e.g. Ahmedabad, Surat, Pune)..."
                className="w-full bg-white text-slate-900 placeholder:text-slate-400 rounded-xl pl-9 pr-8 py-2.5 text-xs sm:text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-white/40"
              />
              {cityInput && (
                <button
                  type="button"
                  onClick={handleClearCity}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <Button
              type="submit"
              size="md"
              className="bg-white text-primary-700 hover:bg-slate-100 border-none font-bold shrink-0"
              leftIcon={<Search className="w-4 h-4" />}
            >
              Search
            </Button>
          </form>
        </div>

        {/* Category Filters Carousel */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold px-1">
            <span>Filter by Industry</span>
            {activeCity && (
              <span className="text-primary-600 font-bold flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                Filtered by: {activeCity}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <TopicChip
              label="All Industries"
              isSelected={selectedCategory === 'ALL'}
              onClick={() => {
                setSelectedCategory('ALL');
                setSelectedSubcategory('ALL');
              }}
            />
            {categories.map((cat) => (
              <TopicChip
                key={cat.id}
                label={cat.name}
                topicId={cat.slug}
                isSelected={selectedCategory === cat.slug || selectedCategory === cat.id}
                onClick={() => {
                  setSelectedCategory(cat.slug);
                  setSelectedSubcategory('ALL');
                }}
              />
            ))}
          </div>

          {selectedCategory !== 'ALL' && availableSubcategories.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <TopicChip
                label="All Subcategories"
                isSelected={selectedSubcategory === 'ALL'}
                onClick={() => setSelectedSubcategory('ALL')}
              />
              {availableSubcategories.map((sub) => (
                <TopicChip
                  key={sub.id}
                  label={sub.name}
                  isSelected={selectedSubcategory === sub.slug || selectedSubcategory === sub.id}
                  onClick={() => setSelectedSubcategory(sub.slug)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Directory Results Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="card-base p-5 space-y-4 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-slate-200" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-slate-200 rounded w-1/2" />
                    <div className="h-3 bg-slate-100 rounded w-1/3" />
                  </div>
                </div>
                <div className="h-10 bg-slate-100 rounded" />
                <div className="h-4 bg-slate-100 rounded w-1/4" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="bg-rose-50 border border-rose-200 rounded-card p-6 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
            <h3 className="text-sm font-bold text-rose-900">Failed to load directory</h3>
            <p className="text-xs text-rose-600">
              {(error as Error)?.message || 'Unable to connect to the directory service.'}
            </p>
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              Try Again
            </Button>
          </div>
        ) : allCompanies.length === 0 ? (
          <EmptyState
            title="No companies found"
            description="We couldn't find any companies matching your selected filters. Try broadening your category or clearing city search."
            actionLabel="Reset Filters"
            onAction={() => {
              setSelectedCategory('ALL');
              handleClearCity();
            }}
          />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allCompanies.map((company) => (
                <CompanyCard key={company.id} company={company} />
              ))}
            </div>

            {/* Auto-Scroll Sentinel */}
            {hasNextPage && (
              <div ref={bottomSentinelRef} className="py-6 flex flex-col items-center justify-center gap-2">
                {isFetchingNextPage && (
                  <div className="flex items-center gap-2 text-sm text-slate-500 font-medium bg-white px-4 py-2 rounded-full border border-slate-200 shadow-xs">
                    <Loader2 className="w-4 h-4 text-primary-600 animate-spin" />
                    <span>Loading more companies...</span>
                  </div>
                )}
              </div>
            )}

            {!hasNextPage && allCompanies.length > 0 && (
              <div className="py-8 text-center text-xs text-slate-400 font-medium">
                You've reached the end of the directory
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function DirectoryPage() {
  return (
    <Suspense
      fallback={
        <AppShell contentMaxWidth="wide">
          <div className="card-base p-12 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
            <p className="text-xs text-slate-500">Loading directory...</p>
          </div>
        </AppShell>
      }
    >
      <DirectoryContent />
    </Suspense>
  );
}
