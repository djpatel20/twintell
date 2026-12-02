'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api-client';
import { getSocket } from '../../../lib/socket';
import { AdminCategory, AdminSubcategory } from '../../../types';
import { CategoryPreviewModal, ChangeSummary } from '../../../components/admin/CategoryPreviewModal';
import { Button } from '../../../components/ui/Button';
import { toast } from '../../../context/ToastContext';
import {
  FolderTree,
  Search,
  Plus,
  Trash2,
  Undo2,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronRight,
  ChevronDown,
  Layers,
  Edit2,
  Package,
  Building2,
  FileText,
  Filter,
  RefreshCw,
  Sparkles,
  Info,
} from 'lucide-react';
import { clsx } from 'clsx';

// Interface for Working State Category
interface WorkingCategory extends AdminCategory {
  tempId?: string;
  isNew?: boolean;
  isModified?: boolean;
  isDeleted?: boolean;
  originalName?: string;
  subcategories: WorkingSubcategory[];
}

interface WorkingSubcategory extends AdminSubcategory {
  tempId?: string;
  isNew?: boolean;
  isModified?: boolean;
  isDeleted?: boolean;
  originalName?: string;
}

export default function AdminCategoriesPage() {
  const queryClient = useQueryClient();

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'CHANGED'>('ALL');
  const [expandedCatIds, setExpandedCatIds] = useState<Set<string>>(new Set());

  // Inline Cell Editing State
  const [editingCell, setEditingCell] = useState<{
    type: 'category' | 'subcategory';
    catIndex: number;
    subIndex?: number;
  } | null>(null);

  // Modal State
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // 1. Fetch Categories with Subcategories & Stats from Backend
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => api.get<{ data: AdminCategory[] }>('/api/admin/categories'),
    staleTime: 60 * 1000,
  });

  const serverCategories = data?.data || [];

  // Working State (Draft that can be edited in an Excel-like fashion)
  const [workingCategories, setWorkingCategories] = useState<WorkingCategory[]>([]);
  const [initialized, setInitialized] = useState(false);

  // Helper to clone server categories into mutable working state
  const populateWorkingCategories = useCallback((categories: AdminCategory[]) => {
    const cloned: WorkingCategory[] = categories.map((cat) => ({
      ...cat,
      originalName: cat.name,
      subcategories: (cat.subcategories || []).map((sub) => ({
        ...sub,
        originalName: sub.name,
      })),
    }));
    setWorkingCategories(cloned);
    setInitialized(true);
    setEditingCell(null);
  }, []);

  // Sync server data into working state on initial load
  useEffect(() => {
    if (serverCategories.length > 0 && !initialized) {
      populateWorkingCategories(serverCategories);
      // Auto-expand first 4 categories on initial page load
      setExpandedCatIds(new Set(serverCategories.slice(0, 4).map((c) => c.id || c.name)));
    }
  }, [serverCategories, initialized, populateWorkingCategories]);

  // Real-time multi-tab / multi-admin synchronization via WebSockets (Socket.io)
  useEffect(() => {
    let isMounted = true;
    let cleanupSocket: (() => void) | undefined;

    getSocket().then((socket) => {
      if (!isMounted) return;
      socket.connect();

      const handleCategoriesUpdated = (freshCategories?: AdminCategory[]) => {
        if (freshCategories && Array.isArray(freshCategories) && freshCategories.length > 0) {
          queryClient.setQueryData(['admin-categories'], { data: freshCategories });

          // Only auto-update working table if the current admin is NOT in the middle of unsaved draft edits
          setWorkingCategories((prev) => {
            const hasUnsavedChanges = prev.some(
              (c) =>
                c.isNew ||
                c.isModified ||
                c.isDeleted ||
                c.subcategories.some((s) => s.isNew || s.isModified || s.isDeleted)
            );
            if (!hasUnsavedChanges) {
              return freshCategories.map((cat) => ({
                ...cat,
                originalName: cat.name,
                subcategories: (cat.subcategories || []).map((sub) => ({
                  ...sub,
                  originalName: sub.name,
                })),
              }));
            }
            return prev;
          });
        } else {
          queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
        }
      };

      socket.on('categories:updated', handleCategoriesUpdated);
      cleanupSocket = () => {
        socket.off('categories:updated', handleCategoriesUpdated);
      };
    });

    return () => {
      isMounted = false;
      if (cleanupSocket) cleanupSocket();
    };
  }, [queryClient]);

  // Compute Unsaved Changes
  const changeSummary: ChangeSummary = useMemo(() => {
    const summary: ChangeSummary = {
      addedCategories: [],
      updatedCategories: [],
      deletedCategories: [],
      addedSubcategories: [],
      updatedSubcategories: [],
      deletedSubcategories: [],
    };

    workingCategories.forEach((cat) => {
      if (cat.isNew && !cat.isDeleted) {
        summary.addedCategories.push({
          tempId: cat.tempId || cat.name,
          name: cat.name,
          subcategoryCount: cat.subcategories.filter((s) => !s.isDeleted).length,
        });
      } else if (cat.id && cat.isDeleted) {
        summary.deletedCategories.push({
          id: cat.id,
          name: cat.originalName || cat.name,
          totalReferences: cat.stats?.totalReferences || 0,
        });
      } else if (cat.id && !cat.isDeleted && cat.originalName && cat.originalName !== cat.name) {
        summary.updatedCategories.push({
          id: cat.id,
          oldName: cat.originalName,
          newName: cat.name,
        });
      }

      // Check subcategories
      if (!cat.isDeleted) {
        cat.subcategories.forEach((sub) => {
          if (sub.isNew && !sub.isDeleted) {
            summary.addedSubcategories.push({
              tempId: sub.tempId || sub.name,
              categoryName: cat.name,
              name: sub.name,
            });
          } else if (sub.id && sub.isDeleted) {
            summary.deletedSubcategories.push({
              id: sub.id,
              categoryName: cat.name,
              name: sub.originalName || sub.name,
              productsCount: sub.productsCount || 0,
            });
          } else if (sub.id && !sub.isDeleted && sub.originalName && sub.originalName !== sub.name) {
            summary.updatedSubcategories.push({
              id: sub.id,
              categoryName: cat.name,
              oldName: sub.originalName,
              newName: sub.name,
            });
          }
        });
      }
    });

    return summary;
  }, [workingCategories]);

  const hasUnsavedChanges =
    changeSummary.addedCategories.length > 0 ||
    changeSummary.updatedCategories.length > 0 ||
    changeSummary.deletedCategories.length > 0 ||
    changeSummary.addedSubcategories.length > 0 ||
    changeSummary.updatedSubcategories.length > 0 ||
    changeSummary.deletedSubcategories.length > 0;

  const totalChangeCount =
    changeSummary.addedCategories.length +
    changeSummary.updatedCategories.length +
    changeSummary.deletedCategories.length +
    changeSummary.addedSubcategories.length +
    changeSummary.updatedSubcategories.length +
    changeSummary.deletedSubcategories.length;

  // Toggle category expansion
  const toggleExpand = (catKey: string) => {
    setExpandedCatIds((prev) => {
      const next = new Set(prev);
      if (next.has(catKey)) next.delete(catKey);
      else next.add(catKey);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedCatIds(new Set(workingCategories.map((c) => c.id || c.tempId || c.name)));
  };

  const collapseAll = () => {
    setExpandedCatIds(new Set());
  };

  // Add a new Category Row
  const handleAddCategory = () => {
    const tempId = `new-cat-${Date.now()}`;
    const newCategory: WorkingCategory = {
      tempId,
      name: `New Category ${workingCategories.length + 1}`,
      slug: `new-category-${workingCategories.length + 1}`,
      isActive: true,
      isNew: true,
      subcategories: [],
    };

    setWorkingCategories((prev) => [newCategory, ...prev]);
    setExpandedCatIds((prev) => new Set(prev).add(tempId));
    setEditingCell({ type: 'category', catIndex: 0 });
  };

  // Add a new Subcategory Row under a Category
  const handleAddSubcategory = (catIndex: number) => {
    const cat = workingCategories[catIndex];
    const catKey = cat.id || cat.tempId || cat.name;
    const tempId = `new-sub-${Date.now()}`;

    const newSub: WorkingSubcategory = {
      tempId,
      categoryId: cat.id,
      name: `New Subcategory ${(cat.subcategories?.length || 0) + 1}`,
      slug: `new-subcategory-${(cat.subcategories?.length || 0) + 1}`,
      isActive: true,
      isNew: true,
      productsCount: 0,
    };

    setWorkingCategories((prev) => {
      const next = [...prev];
      const targetCat = { ...next[catIndex] };
      targetCat.subcategories = [...(targetCat.subcategories || []), newSub];
      next[catIndex] = targetCat;
      return next;
    });

    setExpandedCatIds((prev) => new Set(prev).add(catKey));
    setEditingCell({
      type: 'subcategory',
      catIndex,
      subIndex: cat.subcategories.length,
    });
  };

  // Update Category Name
  const handleUpdateCategoryName = (catIndex: number, newName: string) => {
    setWorkingCategories((prev) => {
      const next = [...prev];
      const cat = { ...next[catIndex] };
      cat.name = newName;
      cat.isModified = cat.name !== cat.originalName;
      next[catIndex] = cat;
      return next;
    });
  };

  // Update Subcategory Name
  const handleUpdateSubcategoryName = (catIndex: number, subIndex: number, newName: string) => {
    setWorkingCategories((prev) => {
      const next = [...prev];
      const cat = { ...next[catIndex] };
      const subList = [...cat.subcategories];
      const sub = { ...subList[subIndex] };
      sub.name = newName;
      sub.isModified = sub.name !== sub.originalName;
      subList[subIndex] = sub;
      cat.subcategories = subList;
      next[catIndex] = cat;
      return next;
    });
  };

  // Mark Category for Delete / Restore
  const handleToggleDeleteCategory = (catIndex: number) => {
    setWorkingCategories((prev) => {
      const next = [...prev];
      const cat = { ...next[catIndex] };
      if (cat.isNew) {
        // If it was just created locally, completely remove it
        return next.filter((_, idx) => idx !== catIndex);
      }
      cat.isDeleted = !cat.isDeleted;
      next[catIndex] = cat;
      return next;
    });
  };

  // Mark Subcategory for Delete / Restore
  const handleToggleDeleteSubcategory = (catIndex: number, subIndex: number) => {
    setWorkingCategories((prev) => {
      const next = [...prev];
      const cat = { ...next[catIndex] };
      const subList = [...cat.subcategories];
      const sub = { ...subList[subIndex] };
      if (sub.isNew) {
        cat.subcategories = subList.filter((_, idx) => idx !== subIndex);
      } else {
        sub.isDeleted = !sub.isDeleted;
        subList[subIndex] = sub;
        cat.subcategories = subList;
      }
      next[catIndex] = cat;
      return next;
    });
  };

  // Discard all changes and restore from server data
  const handleDiscardChanges = () => {
    if (!confirm('Are you sure you want to discard all pending changes?')) return;
    const cloned: WorkingCategory[] = serverCategories.map((cat) => ({
      ...cat,
      originalName: cat.name,
      subcategories: (cat.subcategories || []).map((sub) => ({
        ...sub,
        originalName: sub.name,
      })),
    }));
    setWorkingCategories(cloned);
    setEditingCell(null);
    setValidationError(null);
    toast.info('Changes Discarded', 'Reverted table to last saved state from database.');
  };

  // Pre-save Validation
  const validateBeforeSave = (): boolean => {
    setValidationError(null);

    const seenCatNames = new Set<string>();

    for (let cIdx = 0; cIdx < workingCategories.length; cIdx++) {
      const cat = workingCategories[cIdx];
      if (cat.isDeleted) continue;

      const trimmedCat = cat.name.trim();
      if (!trimmedCat) {
        setValidationError(`Category #${cIdx + 1} has an empty name.`);
        return false;
      }

      const lowerCat = trimmedCat.toLowerCase();
      if (seenCatNames.has(lowerCat)) {
        setValidationError(`Duplicate category name detected: "${trimmedCat}".`);
        return false;
      }
      seenCatNames.add(lowerCat);

      // Check subcategories
      const seenSubNames = new Set<string>();
      for (let sIdx = 0; sIdx < cat.subcategories.length; sIdx++) {
        const sub = cat.subcategories[sIdx];
        if (sub.isDeleted) continue;

        const trimmedSub = sub.name.trim();
        if (!trimmedSub) {
          setValidationError(`Subcategory #${sIdx + 1} under "${trimmedCat}" has an empty name.`);
          return false;
        }

        const lowerSub = trimmedSub.toLowerCase();
        if (seenSubNames.has(lowerSub)) {
          setValidationError(`Duplicate subcategory "${trimmedSub}" under "${trimmedCat}".`);
          return false;
        }
        seenSubNames.add(lowerSub);
      }
    }

    return true;
  };

  const handleReviewClick = () => {
    if (!validateBeforeSave()) {
      toast.error('Validation Error', 'Please correct empty or duplicate names before proceeding.');
      return;
    }
    setIsPreviewOpen(true);
  };

  // Mutation: Sync to Database
  const syncMutation = useMutation({
    mutationFn: () => {
      // Build clean sync payload
      const payload = {
        categories: workingCategories.map((cat) => ({
          id: cat.id,
          name: cat.name.trim(),
          slug: cat.slug,
          icon: cat.icon,
          isActive: cat.isActive !== false,
          isDeleted: Boolean(cat.isDeleted),
          subcategories: cat.subcategories.map((sub) => ({
            id: sub.id,
            name: sub.name.trim(),
            slug: sub.slug,
            isActive: sub.isActive !== false,
            isDeleted: Boolean(sub.isDeleted),
          })),
        })),
      };

      return api.put<{ data: { message: string; summary: any; categories: AdminCategory[] } }>(
        '/api/admin/categories/sync',
        payload
      );
    },
    onSuccess: (res) => {
      setIsPreviewOpen(false);
      toast.success(
        'Database Synchronized',
        res.data?.message || 'Categories and subcategories successfully updated across marketplace.'
      );

      // Instantly update local working state & query cache with fresh categories returned by backend
      const freshCats = res.data?.categories || [];
      if (freshCats.length > 0) {
        populateWorkingCategories(freshCats);
        queryClient.setQueryData(['admin-categories'], { data: freshCats });
      }

      // Background invalidation of other marketplace queries
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
    onError: (err: any) => {
      const msg = err?.message || 'Failed to sync categories with database.';
      setValidationError(msg);
      toast.error('Sync Failed', msg);
    },
  });

  // Filtered List for Table Display
  const filteredCategories = useMemo(() => {
    return workingCategories.filter((cat) => {
      // 1. Status Filter
      if (filterStatus === 'ACTIVE' && (!cat.isActive || cat.isDeleted)) return false;
      if (filterStatus === 'CHANGED') {
        const hasSubChanges = cat.subcategories.some((s) => s.isNew || s.isModified || s.isDeleted);
        const hasCatChanges = cat.isNew || cat.isModified || cat.isDeleted;
        if (!hasCatChanges && !hasSubChanges) return false;
      }

      // 2. Search Keyword Filter
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesCat = cat.name.toLowerCase().includes(term);
        const matchesSub = cat.subcategories.some((s) => s.name.toLowerCase().includes(term));
        if (!matchesCat && !matchesSub) return false;
      }

      return true;
    });
  }, [workingCategories, filterStatus, searchTerm]);

  return (
    <div className="space-y-6 pb-24">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-primary-400 text-xs font-bold uppercase tracking-wider">
            <FolderTree className="w-4 h-4" />
            <span>Taxonomy Management</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-1">
            Dynamic Categories & Subcategories
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Excel-style editable grid to manage industry sectors, create subcategories, and sync taxonomy across Twintell.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              const res = await refetch();
              if (res.data?.data) {
                populateWorkingCategories(res.data.data);
                toast.success('Categories Refreshed', 'Latest data loaded from database.');
              }
            }}
            disabled={isFetching}
            className="text-xs border-slate-700 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800"
            leftIcon={<RefreshCw className={clsx('w-3.5 h-3.5', isFetching && 'animate-spin text-primary-400')} />}
          >
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={handleAddCategory}
            className="text-xs font-bold bg-primary-600 hover:bg-primary-500 text-white shadow-md shadow-primary-600/20"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Add New Category
          </Button>
        </div>
      </div>

      {/* Validation Alert */}
      {validationError && (
        <div className="p-3.5 bg-rose-950/60 border border-rose-800/80 rounded-2xl flex items-center justify-between gap-3 text-xs text-rose-300 animate-fade-in">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{validationError}</span>
          </div>
          <button
            type="button"
            onClick={() => setValidationError(null)}
            className="text-rose-400 hover:text-rose-200 text-xs font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Toolbar: Search, Filters & Expand Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search category or subcategory name..."
            className="w-full bg-slate-950 text-slate-200 text-xs rounded-xl pl-9 pr-4 py-2.5 border border-slate-800 focus:outline-none focus:border-primary-500 placeholder-slate-500"
          />
        </div>

        {/* Filters & Expand Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            {(['ALL', 'ACTIVE', 'CHANGED'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterStatus(mode)}
                className={clsx(
                  'px-3 py-1.5 rounded-lg font-bold transition-all text-xs',
                  filterStatus === mode
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                )}
              >
                {mode === 'ALL' ? 'All' : mode === 'ACTIVE' ? 'Active Only' : `Changed (${totalChangeCount})`}
              </button>
            ))}
          </div>

          <div className="h-6 w-px bg-slate-800 hidden sm:block" />

          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={expandAll}
              className="px-2.5 py-1.5 bg-slate-950 border border-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors font-medium text-[11px]"
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="px-2.5 py-1.5 bg-slate-950 border border-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors font-medium text-[11px]"
            >
              Collapse All
            </button>
          </div>
        </div>
      </div>

      {/* Excel-Like Table Canvas */}
      {isLoading ? (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-16 flex flex-col items-center justify-center space-y-3">
          <Loader2 className="w-8 h-8 text-primary-400 animate-spin" />
          <p className="text-xs text-slate-400">Loading taxonomy & subcategories...</p>
        </div>
      ) : isError ? (
        <div className="bg-rose-950/40 border border-rose-800 rounded-2xl p-6 text-center text-xs text-rose-300">
          Failed to load category taxonomy from server.
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/80 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-3 w-10 text-center">#</th>
                  <th className="py-3 px-3 w-8"></th>
                  <th className="py-3 px-4 min-w-[280px]">Category Name (Click to edit)</th>
                  <th className="py-3 px-4 w-40">Subcategories</th>
                  <th className="py-3 px-4 w-48">Referenced In</th>
                  <th className="py-3 px-4 w-28 text-center">Status</th>
                  <th className="py-3 px-4 w-36 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredCategories.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      No categories match your search or filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredCategories.map((cat, catIdx) => {
                    const catKey = cat.id || cat.tempId || cat.name;
                    const isExpanded = expandedCatIds.has(catKey);
                    const isEditingThisCat =
                      editingCell?.type === 'category' && editingCell.catIndex === catIdx;
                    const hasSubChanges = cat.subcategories.some(
                      (s) => s.isNew || s.isModified || s.isDeleted
                    );

                    return (
                      <React.Fragment key={catKey}>
                        {/* Category Row */}
                        <tr
                          className={clsx(
                            'group transition-colors',
                            cat.isDeleted
                              ? 'bg-rose-950/20 opacity-60'
                              : cat.isNew
                              ? 'bg-emerald-950/20'
                              : cat.isModified
                              ? 'bg-amber-950/15'
                              : 'hover:bg-slate-800/40'
                          )}
                        >
                          {/* Index */}
                          <td className="py-3 px-3 text-center text-slate-500 font-mono text-[11px]">
                            {catIdx + 1}
                          </td>

                          {/* Expand/Collapse Chevron */}
                          <td className="py-3 px-2">
                            <button
                              type="button"
                              onClick={() => toggleExpand(catKey)}
                              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                              title={isExpanded ? 'Collapse' : 'Expand'}
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-primary-400" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>
                          </td>

                          {/* Category Name (Inline Editable Cell) */}
                          <td className="py-2 px-4">
                            {isEditingThisCat && !cat.isDeleted ? (
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  autoFocus
                                  defaultValue={cat.name}
                                  onBlur={(e) => {
                                    handleUpdateCategoryName(catIdx, e.target.value.trim());
                                    setEditingCell(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      handleUpdateCategoryName(catIdx, (e.target as HTMLInputElement).value.trim());
                                      setEditingCell(null);
                                    } else if (e.key === 'Escape') {
                                      setEditingCell(null);
                                    }
                                  }}
                                  className="w-full bg-slate-950 text-white font-bold text-xs px-2.5 py-1.5 rounded-lg border-2 border-primary-500 outline-none shadow-sm"
                                />
                                <span className="text-[10px] text-slate-400 whitespace-nowrap">
                                  Press Enter ↵
                                </span>
                              </div>
                            ) : (
                              <div
                                onClick={() => !cat.isDeleted && setEditingCell({ type: 'category', catIndex: catIdx })}
                                className={clsx(
                                  'flex items-center gap-2 py-1 px-2 rounded-lg cursor-pointer border border-transparent transition-all',
                                  !cat.isDeleted && 'hover:border-slate-700 hover:bg-slate-950/60'
                                )}
                              >
                                <span
                                  className={clsx(
                                    'font-bold text-slate-100 text-xs sm:text-sm',
                                    cat.isDeleted && 'line-through text-rose-400'
                                  )}
                                >
                                  {cat.name}
                                </span>

                                {!cat.isDeleted && (
                                  <Edit2 className="w-3 h-3 text-slate-600 group-hover:text-slate-400 transition-colors ml-1 opacity-0 group-hover:opacity-100" />
                                )}

                                {/* Dirty / New Badges */}
                                {cat.isNew && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                    NEW
                                  </span>
                                )}
                                {cat.isModified && !cat.isNew && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                                    MODIFIED
                                  </span>
                                )}
                                {cat.isDeleted && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                                    DELETED
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Subcategories count */}
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[11px] font-medium border border-slate-700/60">
                              <Layers className="w-3 h-3 text-primary-400" />
                              <span>{cat.subcategories.filter((s) => !s.isDeleted).length} subcategories</span>
                            </span>
                          </td>

                          {/* Referenced In (Stats) */}
                          <td className="py-3 px-4 text-[11px]">
                            {cat.stats ? (
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-flex items-center gap-1 text-slate-400"
                                  title={`${cat.stats.productsCount} products`}
                                >
                                  <Package className="w-3 h-3 text-blue-400" />
                                  <span>{cat.stats.productsCount}</span>
                                </span>
                                <span
                                  className="inline-flex items-center gap-1 text-slate-400"
                                  title={`${cat.stats.companiesCount} companies`}
                                >
                                  <Building2 className="w-3 h-3 text-emerald-400" />
                                  <span>{cat.stats.companiesCount}</span>
                                </span>
                                <span
                                  className="inline-flex items-center gap-1 text-slate-400"
                                  title={`${cat.stats.postsCount} posts`}
                                >
                                  <FileText className="w-3 h-3 text-amber-400" />
                                  <span>{cat.stats.postsCount}</span>
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-600 text-[10px]">—</span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="py-3 px-4 text-center">
                            {cat.isDeleted ? (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                                Removing
                              </span>
                            ) : cat.isActive ? (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                Active
                              </span>
                            ) : (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
                                Inactive
                              </span>
                            )}
                          </td>

                          {/* Row Actions */}
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {!cat.isDeleted && (
                                <button
                                  type="button"
                                  onClick={() => handleAddSubcategory(catIdx)}
                                  className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-primary-600 text-slate-300 hover:text-white transition-all text-xs flex items-center gap-1"
                                  title="Add Subcategory under this Category"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span className="hidden xl:inline text-[10px] font-bold">Subcategory</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleToggleDeleteCategory(catIdx)}
                                className={clsx(
                                  'p-1.5 rounded-lg transition-all text-xs',
                                  cat.isDeleted
                                    ? 'bg-amber-600/20 text-amber-300 hover:bg-amber-600 hover:text-white'
                                    : 'bg-slate-800/80 text-slate-400 hover:bg-rose-600 hover:text-white'
                                )}
                                title={cat.isDeleted ? 'Undo removal' : 'Delete category'}
                              >
                                {cat.isDeleted ? <Undo2 className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* Nested Subcategories Drawer (When Category is expanded) */}
                        {isExpanded && (
                          <tr className="bg-slate-950/70">
                            <td colSpan={7} className="py-3 px-4 pl-12 pr-6 border-b border-slate-800/80">
                              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
                                <div className="flex items-center justify-between pb-2 border-b border-slate-800/80 text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                                  <span>Subcategories under {cat.name}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleAddSubcategory(catIdx)}
                                    className="text-primary-400 hover:text-primary-300 flex items-center gap-1 text-xs lowercase font-semibold"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>add subcategory</span>
                                  </button>
                                </div>

                                {cat.subcategories.length === 0 ? (
                                  <div className="py-4 text-center text-slate-500 text-xs">
                                    No subcategories configured yet.{' '}
                                    <button
                                      type="button"
                                      onClick={() => handleAddSubcategory(catIdx)}
                                      className="text-primary-400 hover:underline font-semibold ml-1"
                                    >
                                      Create one now
                                    </button>
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    {cat.subcategories.map((sub, subIdx) => {
                                      const isEditingThisSub =
                                        editingCell?.type === 'subcategory' &&
                                        editingCell.catIndex === catIdx &&
                                        editingCell.subIndex === subIdx;

                                      return (
                                        <div
                                          key={sub.id || sub.tempId || subIdx}
                                          className={clsx(
                                            'flex items-center justify-between py-1.5 px-3 rounded-lg border text-xs transition-colors',
                                            sub.isDeleted
                                              ? 'bg-rose-950/20 border-rose-900/40 opacity-60'
                                              : sub.isNew
                                              ? 'bg-emerald-950/20 border-emerald-900/40'
                                              : sub.isModified
                                              ? 'bg-amber-950/20 border-amber-900/40'
                                              : 'bg-slate-950/50 border-slate-800/80 hover:border-slate-700'
                                          )}
                                        >
                                          {/* Subcategory Name (Inline Editable) */}
                                          <div className="flex-1 flex items-center gap-2">
                                            {isEditingThisSub && !sub.isDeleted ? (
                                              <input
                                                type="text"
                                                autoFocus
                                                defaultValue={sub.name}
                                                onBlur={(e) => {
                                                  handleUpdateSubcategoryName(catIdx, subIdx, e.target.value.trim());
                                                  setEditingCell(null);
                                                }}
                                                onKeyDown={(e) => {
                                                  if (e.key === 'Enter') {
                                                    handleUpdateSubcategoryName(
                                                      catIdx,
                                                      subIdx,
                                                      (e.target as HTMLInputElement).value.trim()
                                                    );
                                                    setEditingCell(null);
                                                  } else if (e.key === 'Escape') {
                                                    setEditingCell(null);
                                                  }
                                                }}
                                                className="bg-slate-900 text-white font-medium text-xs px-2 py-1 rounded border-2 border-primary-500 outline-none max-w-sm"
                                              />
                                            ) : (
                                              <span
                                                onClick={() =>
                                                  !sub.isDeleted &&
                                                  setEditingCell({
                                                    type: 'subcategory',
                                                    catIndex: catIdx,
                                                    subIndex: subIdx,
                                                  })
                                                }
                                                className={clsx(
                                                  'cursor-pointer hover:text-white flex items-center gap-2',
                                                  sub.isDeleted
                                                    ? 'line-through text-rose-400'
                                                    : 'text-slate-200'
                                                )}
                                              >
                                                <span>{sub.name}</span>
                                                <Edit2 className="w-2.5 h-2.5 text-slate-600 hover:text-slate-400 ml-1" />
                                              </span>
                                            )}

                                            {/* Subcategory Badges */}
                                            {sub.isNew && (
                                              <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-400">
                                                NEW
                                              </span>
                                            )}
                                            {sub.isModified && !sub.isNew && (
                                              <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-amber-500/20 text-amber-400">
                                                MODIFIED
                                              </span>
                                            )}
                                            {sub.isDeleted && (
                                              <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-rose-500/20 text-rose-400">
                                                DELETED
                                              </span>
                                            )}
                                          </div>

                                          {/* Stats & Actions */}
                                          <div className="flex items-center gap-3">
                                            {sub.productsCount !== undefined && sub.productsCount > 0 && (
                                              <span className="text-[10px] text-slate-400 flex items-center gap-1">
                                                <Package className="w-3 h-3 text-blue-400" />
                                                <span>{sub.productsCount} products</span>
                                              </span>
                                            )}

                                            <button
                                              type="button"
                                              onClick={() => handleToggleDeleteSubcategory(catIdx, subIdx)}
                                              className={clsx(
                                                'p-1 rounded text-slate-400 hover:text-white transition-colors',
                                                sub.isDeleted ? 'text-amber-400 hover:text-amber-300' : 'hover:bg-rose-900/50 hover:text-rose-300'
                                              )}
                                              title={sub.isDeleted ? 'Undo removal' : 'Remove subcategory'}
                                            >
                                              {sub.isDeleted ? (
                                                <Undo2 className="w-3 h-3" />
                                              ) : (
                                                <Trash2 className="w-3 h-3" />
                                              )}
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sticky Bottom Action Bar for Unsaved Changes */}
      {hasUnsavedChanges && (
        <div className="fixed bottom-4 left-4 right-4 lg:left-72 max-w-5xl mx-auto z-40 bg-slate-900/95 border border-primary-500/40 rounded-2xl p-4 shadow-2xl backdrop-blur-md animate-fade-in flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
              <AlertCircle className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-white">
                You have {totalChangeCount} unsaved change{totalChangeCount === 1 ? '' : 's'}
              </p>
              <p className="text-[11px] text-slate-400">
                Changes will not appear on Twintell until you synchronize with the database.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDiscardChanges}
              className="text-xs border-slate-700 bg-slate-800 text-slate-300 hover:text-white"
            >
              Discard Changes
            </Button>
            <Button
              size="sm"
              onClick={handleReviewClick}
              className="text-xs font-bold bg-primary-600 hover:bg-primary-500 text-white shadow-lg shadow-primary-600/30 px-4"
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              Review & Save Changes
            </Button>
          </div>
        </div>
      )}

      {/* Confirmation & Impact Preview Dialog */}
      <CategoryPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        onConfirm={() => syncMutation.mutate()}
        isSaving={syncMutation.isPending}
        summary={changeSummary}
      />
    </div>
  );
}
