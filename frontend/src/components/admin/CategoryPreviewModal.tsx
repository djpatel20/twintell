'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  X,
  Layers,
  ArrowRight,
  ShieldCheck,
  Package,
  PlusCircle,
  Edit2,
  Trash2,
  Loader2,
} from 'lucide-react';
import { Button } from '../ui/Button';

export interface ChangeSummary {
  addedCategories: Array<{ tempId: string; name: string; subcategoryCount: number }>;
  updatedCategories: Array<{ id: string; oldName: string; newName: string }>;
  deletedCategories: Array<{ id: string; name: string; totalReferences: number }>;
  addedSubcategories: Array<{ tempId: string; categoryName: string; name: string }>;
  updatedSubcategories: Array<{ id: string; categoryName: string; oldName: string; newName: string }>;
  deletedSubcategories: Array<{ id: string; categoryName: string; name: string; productsCount: number }>;
}

interface CategoryPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isSaving: boolean;
  summary: ChangeSummary;
}

export function CategoryPreviewModal({
  isOpen,
  onClose,
  onConfirm,
  isSaving,
  summary,
}: CategoryPreviewModalProps) {
  if (!isOpen) return null;

  const totalChanges =
    summary.addedCategories.length +
    summary.updatedCategories.length +
    summary.deletedCategories.length +
    summary.addedSubcategories.length +
    summary.updatedSubcategories.length +
    summary.deletedSubcategories.length;

  const deactivationsWithReferences =
    summary.deletedCategories.filter((c) => c.totalReferences > 0).length +
    summary.deletedSubcategories.filter((s) => s.productsCount > 0).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary-600/20 text-primary-400 border border-primary-500/20 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Review Category & Taxonomy Changes</h3>
              <p className="text-xs text-slate-400">
                {totalChanges} pending {totalChanges === 1 ? 'change' : 'changes'} to synchronize with marketplace database
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs text-slate-300">
          {/* Safe Deactivation Notice */}
          {deactivationsWithReferences > 0 && (
            <div className="p-3.5 bg-amber-950/40 border border-amber-800/60 rounded-xl flex items-start gap-3 text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-amber-300">Safe Deactivation Strategy Active</p>
                <p className="text-[11px] text-amber-200/90 leading-relaxed">
                  Items with linked products or companies will be safely deactivated (<code className="bg-amber-900/50 px-1 py-0.5 rounded text-amber-300">isActive = false</code>) rather than physically deleted. Existing product records, relationships, and history will remain 100% intact.
                </p>
              </div>
            </div>
          )}

          {/* 1. New Additions */}
          {(summary.addedCategories.length > 0 || summary.addedSubcategories.length > 0) && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-emerald-400 font-bold uppercase tracking-wider text-[11px]">
                <PlusCircle className="w-3.5 h-3.5" />
                <span>New Items to Create ({summary.addedCategories.length + summary.addedSubcategories.length})</span>
              </div>
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 space-y-2">
                {summary.addedCategories.map((c, i) => (
                  <div key={i} className="flex items-center justify-between text-slate-200">
                    <span className="font-semibold flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      Category: {c.name}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {c.subcategoryCount} {c.subcategoryCount === 1 ? 'subcategory' : 'subcategories'}
                    </span>
                  </div>
                ))}
                {summary.addedSubcategories.map((s, i) => (
                  <div key={i} className="flex items-center justify-between text-slate-300 pl-4 border-l-2 border-emerald-500/30">
                    <span>
                      Subcategory: <strong className="text-emerald-300">{s.name}</strong>
                    </span>
                    <span className="text-[10px] text-slate-500">Under: {s.categoryName}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. Renames / Updates */}
          {(summary.updatedCategories.length > 0 || summary.updatedSubcategories.length > 0) && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-blue-400 font-bold uppercase tracking-wider text-[11px]">
                <Edit2 className="w-3.5 h-3.5" />
                <span>Items to Rename ({summary.updatedCategories.length + summary.updatedSubcategories.length})</span>
              </div>
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 space-y-2">
                {summary.updatedCategories.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 text-slate-200">
                    <span className="text-slate-400 line-through">{c.oldName}</span>
                    <ArrowRight className="w-3 h-3 text-blue-400 shrink-0" />
                    <span className="font-semibold text-blue-300">{c.newName}</span>
                  </div>
                ))}
                {summary.updatedSubcategories.map((s, i) => (
                  <div key={i} className="flex items-center justify-between text-slate-300 pl-4 border-l-2 border-blue-500/30">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 line-through">{s.oldName}</span>
                      <ArrowRight className="w-3 h-3 text-blue-400 shrink-0" />
                      <span className="font-semibold text-blue-300">{s.newName}</span>
                    </div>
                    <span className="text-[10px] text-slate-500">In {s.categoryName}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. Deletions & Deactivations */}
          {(summary.deletedCategories.length > 0 || summary.deletedSubcategories.length > 0) && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-rose-400 font-bold uppercase tracking-wider text-[11px]">
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  Items to Remove / Deactivate ({summary.deletedCategories.length + summary.deletedSubcategories.length})
                </span>
              </div>
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 space-y-2">
                {summary.deletedCategories.map((c, i) => (
                  <div key={i} className="flex items-center justify-between text-slate-300">
                    <span className="font-semibold text-rose-300">{c.name}</span>
                    {c.totalReferences > 0 ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30">
                        {c.totalReferences} references (Safe Deactivation)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-rose-500/20 text-rose-300 font-bold border border-rose-500/30">
                        0 references (Permanent Delete)
                      </span>
                    )}
                  </div>
                ))}
                {summary.deletedSubcategories.map((s, i) => (
                  <div key={i} className="flex items-center justify-between text-slate-300 pl-4 border-l-2 border-rose-500/30">
                    <span>
                      Subcategory: <strong className="text-rose-300">{s.name}</strong>{' '}
                      <span className="text-[10px] text-slate-500">({s.categoryName})</span>
                    </span>
                    {s.productsCount > 0 ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30">
                        {s.productsCount} products (Safe Deactivation)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-rose-500/20 text-rose-300 font-bold border border-rose-500/30">
                        0 products (Permanent Delete)
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-800 flex items-center justify-between bg-slate-900/60">
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isSaving}
            className="text-xs border-slate-700 bg-slate-800 text-slate-300 hover:text-white"
          >
            Cancel & Go Back
          </Button>

          <Button
            size="sm"
            onClick={onConfirm}
            isLoading={isSaving}
            className="text-xs font-bold bg-primary-600 hover:bg-primary-500 text-white shadow-lg shadow-primary-600/30 px-5"
          >
            Confirm & Synchronize
          </Button>
        </div>
      </div>
    </div>
  );
}
