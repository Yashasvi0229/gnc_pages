import React from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Trash2, AlertTriangle, Plus } from 'lucide-react';
import clsx from 'clsx';
import Button from '../common/Button';

/**
 * Line Items Table per spec 7.4:
 * Columns: # | Date | Description | Category | Qty (Hours) | Rate | Total | Actions
 * Features:
 *  - AI-suggested rows: light blue background tint
 *  - Manual rows: white
 *  - Low-confidence rows: yellow left border + warning icon
 *  - Drag handle for reordering (dnd-kit per spec 7.8)
 *  - Section grouping dropdown per row (Section 1 / 2 / 3)
 *  - "+ Add Line Item" button below table
 */
export default function LineItemsTable({
  items,
  categories,
  sections = ['Section 1', 'Section 2', 'Section 3'],
  onChange,
  onAdd,
  onDelete,
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = items.findIndex((i) => i.id === active.id);
    const newIdx = items.findIndex((i) => i.id === over.id);
    onChange(arrayMove(items, oldIdx, newIdx));
  };

  const updateRow = (id, patch) => {
    onChange(items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-body">
          <thead className="bg-slate-50 text-small text-slate-600 uppercase tracking-wide">
            <tr>
              <th className="w-8 py-2"></th>
              <th className="w-10 text-center py-2">#</th>
              <th className="text-left py-2 px-2">Date</th>
              <th className="text-left py-2 px-2 min-w-[240px]">Description</th>
              <th className="text-left py-2 px-2 min-w-[180px]">Category</th>
              <th className="text-right py-2 px-2 w-24">Qty (Hrs)</th>
              <th className="text-right py-2 px-2 w-24">Rate</th>
              <th className="text-right py-2 px-2 w-28">Total</th>
              <th className="text-left py-2 px-2 w-32">Section</th>
              <th className="w-12 py-2"></th>
            </tr>
          </thead>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={items.map((i) => i.id)}
              strategy={verticalListSortingStrategy}
            >
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-500">
                      No line items yet. Click <em>Add Line Item</em> below.
                    </td>
                  </tr>
                ) : (
                  items.map((row, idx) => (
                    <LineItemRow
                      key={row.id}
                      row={row}
                      index={idx}
                      categories={categories}
                      sections={sections}
                      onUpdate={(patch) => updateRow(row.id, patch)}
                      onDelete={() => onDelete?.(row.id)}
                    />
                  ))
                )}
              </tbody>
            </SortableContext>
          </DndContext>
        </table>
      </div>

      <div className="border-t border-slate-200 p-3 bg-white">
        <Button variant="ghost" leftIcon={Plus} onClick={onAdd} size="sm">
          Add Line Item
        </Button>
      </div>
    </div>
  );
}

function LineItemRow({ row, index, categories, sections, onUpdate, onDelete }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isAI = row.source === 'ai';
  const isLowConfidence = row.confidence === 'Low';
  const total = (Number(row.qty) || 0) * (Number(row.rate) || 0);

  return (
    <tr
      ref={setNodeRef}
      style={style}
      className={clsx(
        'border-t border-slate-100',
        isAI && 'bg-blue-50/40',
        isLowConfidence && 'border-l-4 border-l-warning',
        isDragging && 'opacity-50 bg-white shadow'
      )}
    >
      <td className="text-center align-middle py-2">
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600"
          aria-label="Drag to reorder"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      </td>
      <td className="text-center align-middle text-small text-slate-500 py-2">
        {index + 1}
      </td>
      <td className="py-2 px-2">
        <input
          type="date"
          value={row.date || ''}
          onChange={(e) => onUpdate({ date: e.target.value })}
          className="w-full text-body border-0 bg-transparent px-1 py-1 rounded focus:bg-white focus:ring-1 focus:ring-primary focus:outline-none"
        />
      </td>
      <td className="py-2 px-2">
        <div className="flex items-center gap-1">
          {isLowConfidence && (
            <AlertTriangle
              className="h-4 w-4 text-warning shrink-0"
              title="Low confidence — review recommended"
            />
          )}
          <input
            type="text"
            value={row.description || ''}
            onChange={(e) => onUpdate({ description: e.target.value })}
            placeholder="Description"
            className="w-full text-body border-0 bg-transparent px-1 py-1 rounded focus:bg-white focus:ring-1 focus:ring-primary focus:outline-none"
          />
        </div>
      </td>
      <td className="py-2 px-2">
        <select
          value={row.category || ''}
          onChange={(e) => onUpdate({ category: e.target.value })}
          className="w-full text-body border-0 bg-transparent px-1 py-1 rounded focus:bg-white focus:ring-1 focus:ring-primary focus:outline-none"
        >
          <option value="">Select</option>
          {categories.map((c) => (
            <option key={c.id} value={c.description}>
              {c.description}
            </option>
          ))}
        </select>
      </td>
      <td className="py-2 px-2 text-right">
        <input
          type="number"
          step="0.1"
          min="0"
          value={row.qty ?? ''}
          onChange={(e) => onUpdate({ qty: parseFloat(e.target.value) || 0 })}
          className="w-20 text-body text-right border-0 bg-transparent px-1 py-1 rounded focus:bg-white focus:ring-1 focus:ring-primary focus:outline-none"
        />
      </td>
      <td className="py-2 px-2 text-right">
        <input
          type="number"
          step="0.01"
          min="0"
          value={row.rate ?? ''}
          onChange={(e) => onUpdate({ rate: parseFloat(e.target.value) || 0 })}
          className="w-20 text-body text-right border-0 bg-transparent px-1 py-1 rounded focus:bg-white focus:ring-1 focus:ring-primary focus:outline-none"
        />
      </td>
      <td className="py-2 px-2 text-right font-semibold text-slate-900">
        ${total.toFixed(2)}
      </td>
      <td className="py-2 px-2">
        <select
          value={row.section || sections[0]}
          onChange={(e) => onUpdate({ section: e.target.value })}
          className="w-full text-body border-0 bg-transparent px-1 py-1 rounded focus:bg-white focus:ring-1 focus:ring-primary focus:outline-none"
        >
          {sections.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </td>
      <td className="py-2 px-2 text-center">
        <button
          onClick={onDelete}
          className="p-1 rounded hover:bg-red-50 text-slate-400 hover:text-error"
          aria-label="Delete row"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </td>
    </tr>
  );
}
