import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Filter, Search } from 'lucide-react';
import type { DetectedObject } from '../types/vision';
import { formatBoundingBox, getCategoryColor } from '../utils/canvasUtils';

interface DetectionResultsPanelProps {
  objects: DetectedObject[];
  coordinateFormat: 'normalized' | 'percentage';
  highlightedObjectId: string | null;
  onHighlightObject: (id: string | null) => void;
  sourceLabel?: string;
  emptyMessage?: string;
  showFrameColumn?: boolean;
}

type SortOption = 'default' | 'name-asc' | 'category-asc' | 'confidence-desc';

export const DetectionResultsPanel: React.FC<DetectionResultsPanelProps> = ({
  objects,
  coordinateFormat,
  highlightedObjectId,
  onHighlightObject,
  sourceLabel,
  emptyMessage = 'No objects detected in this visual input.',
  showFrameColumn = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState<SortOption>('default');

  const categories = useMemo(() => {
    const unique = new Set(objects.map((o) => o.category));
    return ['All', ...Array.from(unique).sort()];
  }, [objects]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = objects.filter((obj) => {
      if (selectedCategory !== 'All' && obj.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        obj.name.toLowerCase().includes(q) ||
        obj.category.toLowerCase().includes(q) ||
        obj.description.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'name-asc') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === 'category-asc') {
      return [...list].sort((a, b) => a.category.localeCompare(b.category));
    }
    if (sortBy === 'confidence-desc') {
      return [...list].sort(
        (a, b) => (b.estimatedConfidence ?? -1) - (a.estimatedConfidence ?? -1)
      );
    }
    return list;
  }, [objects, searchQuery, selectedCategory, sortBy]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Detected Objects</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              <span className="tabular-nums font-medium text-slate-700">
                {filteredAndSorted.length}
              </span>{' '}
              of <span className="tabular-nums">{objects.length}</span> shown
              {sourceLabel ? (
                <>
                  <span className="mx-1.5 text-slate-300">·</span>
                  <span>{sourceLabel}</span>
                </>
              ) : null}
            </p>
          </div>
        </div>

        {objects.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search objects..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="relative">
              <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter by category"
                className="w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort detected objects"
                className="w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                <option value="default">Detection Order</option>
                <option value="name-asc">Name (A–Z)</option>
                <option value="category-asc">Category (A–Z)</option>
                <option value="confidence-desc">AI Est. Certainty (High–Low)</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {objects.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-slate-500">{emptyMessage}</div>
      ) : filteredAndSorted.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-slate-500">
          No detected objects match your current search or category filter.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {filteredAndSorted.map((obj) => {
            const isHighlighted = highlightedObjectId === obj.id;
            const color = getCategoryColor(obj.category);
            return (
              <div
                key={obj.id}
                onMouseEnter={() => onHighlightObject(obj.id)}
                onMouseLeave={() => onHighlightObject(null)}
                onClick={() => onHighlightObject(isHighlighted ? null : obj.id)}
                className={`cursor-pointer px-5 py-3.5 transition-colors ${
                  isHighlighted ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-semibold text-slate-900">{obj.name}</span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs font-medium text-slate-600">{obj.category}</span>
                    {showFrameColumn && obj.frameIndex !== undefined && (
                      <>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="font-mono text-xs tabular-nums text-blue-700">
                          Frame {obj.frameIndex + 1} ({obj.timestampFormatted})
                        </span>
                      </>
                    )}
                  </div>

                  {obj.estimatedConfidence !== null && (
                    <span
                      className="font-mono text-xs tabular-nums text-slate-600"
                      title="AI-estimated visual clarity score (not a calibrated statistical probability)"
                    >
                      AI-est. {obj.estimatedConfidence}%
                    </span>
                  )}
                </div>

                <p className="mt-1.5 pl-5 text-sm leading-relaxed text-slate-600">
                  {obj.description}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 pl-5 text-xs text-slate-500">
                  <span>
                    Approx. Position:{' '}
                    <code className="font-mono tabular-nums text-slate-700">
                      {formatBoundingBox(obj.boundingBox, coordinateFormat)}
                    </code>
                  </span>
                  {sourceLabel && !showFrameColumn && (
                    <span>
                      Source: <span className="text-slate-700">{sourceLabel}</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
