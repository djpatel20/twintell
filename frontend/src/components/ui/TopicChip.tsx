'use client';

import React from 'react';
import { Chip, ChipProps } from './Chip';

export const CATEGORY_COLORS: Record<string, string> = {
  // 13 Unified Business Categories
  'industrial-plants-machinery': 'var(--cat-mfg)',
  'industrial-equipment-supplies': 'var(--cobalt)',
  'electrical-electronics': 'var(--cat-tech)',
  'construction-building-materials': 'var(--cat-wholesale)',
  'textiles-apparel-fashion': '#8b5cf6',
  'food-beverages-agriculture': '#10b981',
  'chemicals': '#f43f5e',
  'plastics-rubber': '#06b6d4',
  'metals-steel-minerals': '#64748b',
  'packaging-printing-paper': '#f59e0b',
  'beauty-personal-care-wellness': '#ec4899',
  'automotive-spare-parts': '#ef4444',
  'it-software-digital-services': '#6366f1',

  // Legacy topics
  MANUFACTURING: 'var(--cat-mfg)',
  BUSINESS_NEWS: 'var(--cat-news)',
  PRODUCTS: 'var(--cat-products)',
  WHOLESALE: 'var(--cat-wholesale)',
  D2C_BRANDS: 'var(--cat-d2c)',
  TECHNOLOGY: 'var(--cat-tech)',
  AGRICULTURE: 'var(--cat-products)',
  FINANCE: 'var(--cat-mfg)',
  JOBS: 'var(--cat-news)',
  MEMES: 'var(--cat-d2c)',
};

const FALLBACK_CATEGORY_PALETTE = [
  '#2563eb', // blue
  '#0d9488', // teal
  '#7c3aed', // violet
  '#db2777', // pink
  '#ea580c', // orange
  '#059669', // emerald
  '#0284c7', // sky
  '#d97706', // amber
  '#4f46e5', // indigo
  '#dc2626', // red
  '#65a30d', // lime
  '#9333ea', // purple
];

/**
 * Returns a consistent color for a category slug or topic ID.
 * Falls back to a deterministic hash-based palette color for dynamically added categories,
 * while keeping 'ALL' dot-free.
 */
export function getCategoryColor(topicId?: string): string | undefined {
  if (!topicId || topicId === 'ALL') return undefined;
  if (CATEGORY_COLORS[topicId]) return CATEGORY_COLORS[topicId];

  let hash = 0;
  for (let i = 0; i < topicId.length; i++) {
    hash = (hash * 31 + topicId.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_CATEGORY_PALETTE[hash % FALLBACK_CATEGORY_PALETTE.length];
}

export interface TopicChipProps extends Omit<ChipProps, 'dotColor'> {
  topicId?: string;
  dotColor?: string;
}

export function TopicChip({ topicId, dotColor, ...props }: TopicChipProps) {
  const resolvedDot = dotColor || getCategoryColor(topicId);
  return <Chip dotColor={resolvedDot} {...props} />;
}
