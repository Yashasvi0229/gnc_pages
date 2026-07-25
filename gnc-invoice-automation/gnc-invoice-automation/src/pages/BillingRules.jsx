import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Navigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Plus,
  Upload,
  Edit,
  Trash2,
  Clock,
  AlertTriangle,
  ChevronRight,
  X,
  RotateCcw,
} from 'lucide-react';
import Button from '../components/common/Button';
import { Input, Select, Textarea } from '../components/common/Input';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import Toggle from '../components/common/Toggle';
import EmptyState from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/LoadingSkeleton';
import useAuth from '../hooks/useAuth';
import { rulesApi, clientApi } from '../services/api';
import { ruleFormSchema } from '../utils/validators';
import { formatDateTime } from '../utils/formatters';

/**
 * Screen 9 — Billing Rules (Admin) (spec section 11)
 * Route: /rules
 */
export default function BillingRules() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  return <BillingRulesInner />;
}

function BillingRulesInner() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [historyRule, setHistoryRule] = useState(null);

  const rulesQ = useQuery({
    queryKey: ['rules'],
    queryFn: () => rulesApi.list().then((r) => r.data),
  });

  const clientsQ = useQuery({
    queryKey: ['clients-all'],
    queryFn: () => clientApi.list().then((r) => r.data),
  });

  const updateM = useMutation({
    mutationFn: ({ id, patch }) => rulesApi.update(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rules'] }),
    onError: () => toast.error('Failed to update rule'),
  });

  const deleteM = useMutation({
    mutationFn: (id) => rulesApi.delete(id),
    onSuccess: () => {
      toast.success('Rule deleted');
      qc.invalidateQueries({ queryKey: ['rules'] });
    },
    onError: () => toast.error('Failed to delete rule'),
  });

  const rules = rulesQ.data?.items || [];
  const clients = clientsQ.data?.items || [];

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6">
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <h1 className="text-h1 text-slate-900">Billing Rules</h1>
          <p className="text-body text-slate-500 mt-1">
            Internal Hours Allocation Guidelines used by AI for hours calculation
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            leftIcon={Upload}
            onClick={() => setImportOpen(true)}
          >
            Import from Excel
          </Button>
          <Button leftIcon={Plus} onClick={() => setEditing({})}>
            Add New Rule
          </Button>
        </div>
      </div>

      {/* Warning banner — spec 11.2 */}
      <div className="bg-yellow-50 border border-warning/30 rounded-md p-3 mb-4 flex items-start gap-2">
        <AlertTriangle className="h-4 w-4 text-yellow-800 shrink-0 mt-0.5" />
        <p className="text-small text-yellow-800">
          Changes to these rules will affect future AI recommendations. Existing
          invoices are not affected.
        </p>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-card overflow-hidden">
        {rulesQ.isLoading ? (
          <TableSkeleton rows={10} cols={8} />
        ) : rules.length === 0 ? (
          <EmptyState
            title="No rules defined"
            message="Import from Excel or add rules manually to get started."
            action={
              <Button leftIcon={Upload} onClick={() => setImportOpen(true)}>
                Import from Excel
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th className="w-16">S. No.</th>
                  <th className="min-w-[280px]">Description</th>
                  <th className="w-20 text-right">Hours</th>
                  <th className="w-36">UoM (Unit)</th>
                  <th className="min-w-[240px]">Comments</th>
                  <th className="w-40">Client-Specific</th>
                  <th className="w-24">Active</th>
                  <th className="w-32 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((rule, idx) => (
                  <InlineRuleRow
                    key={rule.id}
                    rule={rule}
                    index={idx + 1}
                    clients={clients}
                    onUpdate={(patch) =>
                      updateM.mutate({ id: rule.id, patch })
                    }
                    onEdit={() => setEditing(rule)}
                    onDelete={() => setDeleting(rule)}
                    onHistory={() => setHistoryRule(rule)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit modal */}
      {editing !== null && (
        <RuleFormModal
          rule={editing}
          clients={clients}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ['rules'] });
          }}
        />
      )}

      {/* Delete confirm */}
      <ConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          deleteM.mutate(deleting.id);
          setDeleting(null);
        }}
        title="Delete rule?"
        message={`This will delete "${deleting?.description}". Existing invoices are not affected.`}
        confirmText="Delete"
        loading={deleteM.isPending}
      />

      {/* Import modal */}
      {importOpen && (
        <ImportModal
          onClose={() => setImportOpen(false)}
          onImported={() => {
            setImportOpen(false);
            qc.invalidateQueries({ queryKey: ['rules'] });
          }}
        />
      )}

      {/* History panel — spec 11.2 */}
      {historyRule && (
        <HistoryPanel
          rule={historyRule}
          onClose={() => setHistoryRule(null)}
          onReverted={() => qc.invalidateQueries({ queryKey: ['rules'] })}
        />
      )}
    </div>
  );
}

/**
 * Inline-editable rule row per spec 11.3:
 * Click any editable cell -> enable editing -> save on blur or Enter.
 */
function InlineRuleRow({ rule, index, clients, onUpdate, onEdit, onDelete, onHistory }) {
  const [description, setDescription] = useState(rule.description);
  const [hours, setHours] = useState(rule.hours);
  const [uom, setUom] = useState(rule.uom);
  const [comments, setComments] = useState(rule.comments || '');

  const saveIfChanged = (field, value, original) => {
    if (value === original) return;
    onUpdate({ [field]: value });
  };

  const scope = rule.applies_to === 'Global'
    ? 'Global'
    : (rule.client_names || rule.client_ids || []).join(', ') || 'Specific';

  return (
    <tr>
      <td className="text-slate-500 text-small">{index}</td>
      <td>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onBlur={() => saveIfChanged('description', description, rule.description)}
          onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
          className="w-full text-body border-0 bg-transparent px-1 py-1 rounded focus:bg-white focus:ring-1 focus:ring-primary focus:outline-none"
        />
      </td>
      <td className="text-right">
        <input
          type="number"
          step="0.1"
          value={hours}
          onChange={(e) => setHours(parseFloat(e.target.value) || 0)}
          onBlur={() => saveIfChanged('hours', hours, rule.hours)}
          className="w-20 text-body text-right border-0 bg-transparent px-1 py-1 rounded focus:bg-white focus:ring-1 focus:ring-primary focus:outline-none"
        />
      </td>
      <td>
        <select
          value={uom}
          onChange={(e) => {
            setUom(e.target.value);
            onUpdate({ uom: e.target.value });
          }}
          className="w-full text-body border-0 bg-transparent px-1 py-1 rounded focus:bg-white focus:ring-1 focus:ring-primary focus:outline-none"
        >
          <option value="Hrs.">Hrs.</option>
          <option value="Min">Min</option>
          <option value="per page">per page</option>
          <option value="per line">per line</option>
          <option value="per contractor">per contractor</option>
        </select>
      </td>
      <td>
        <textarea
          rows={1}
          value={comments}
          onChange={(e) => setComments(e.target.value)}
          onBlur={() => saveIfChanged('comments', comments, rule.comments || '')}
          className="w-full text-body border-0 bg-transparent px-1 py-1 rounded focus:bg-white focus:ring-1 focus:ring-primary focus:outline-none resize-none"
        />
      </td>
      <td className="text-slate-600 text-small">{scope}</td>
      <td>
        <Toggle
          checked={rule.active}
          onChange={(v) => onUpdate({ active: v })}
        />
      </td>
      <td className="text-right">
        <div className="flex items-center gap-1 justify-end">
          <button
            onClick={onEdit}
            className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
            title="Edit"
          >
            <Edit className="h-4 w-4" />
          </button>
          <button
            onClick={onHistory}
            className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
            title="History"
          >
            <Clock className="h-4 w-4" />
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 rounded hover:bg-red-50 text-error"
            title="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </td>
    </tr>
  );
}

function RuleFormModal({ rule, clients, onClose, onSaved }) {
  const isNew = !rule?.id;
  const [saving, setSaving] = useState(false);
  const [selectedClients, setSelectedClients] = useState(rule?.client_ids || []);

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
    setValue,
  } = useForm({
    resolver: zodResolver(ruleFormSchema),
    defaultValues: {
      description: rule?.description || '',
      hours: rule?.hours ?? 0,
      uom: rule?.uom || 'Hrs.',
      comments: rule?.comments || '',
      applies_to: rule?.applies_to || 'Global',
      client_ids: rule?.client_ids || [],
      active: rule?.active ?? true,
    },
  });

  const applies = watch('applies_to');
  const active = watch('active');

  const onSubmit = async (data) => {
    setSaving(true);
    try {
      const payload = {
        ...data,
        client_ids: applies === 'Specific' ? selectedClients : [],
      };
      if (isNew) await rulesApi.create(payload);
      else await rulesApi.update(rule.id, payload);
      toast.success(isNew ? 'Rule created' : 'Rule updated');
      onSaved?.();
    } catch {
      toast.error('Failed to save rule');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={true}
      onClose={onClose}
      title={isNew ? 'Add New Rule' : 'Edit Rule'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(onSubmit)} loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <Textarea
          label="Description"
          required
          rows={2}
          {...register('description')}
          error={errors.description?.message}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Hours"
            type="number"
            step="0.1"
            min="0"
            required
            {...register('hours')}
            error={errors.hours?.message}
          />
          <Select label="Unit of Measurement" {...register('uom')}>
            <option>Hrs.</option>
            <option>Min</option>
            <option>per page</option>
            <option>per line</option>
            <option>per contractor</option>
          </Select>
        </div>
        <Textarea label="Comments" rows={3} {...register('comments')} />
        <div>
          <label className="block text-body font-medium text-slate-700 mb-1">
            Applies to Client
          </label>
          <div className="flex gap-4 mb-2">
            <label className="flex items-center gap-2 text-body">
              <input
                type="radio"
                value="Global"
                {...register('applies_to')}
                className="text-primary focus:ring-primary"
              />
              Global (all clients)
            </label>
            <label className="flex items-center gap-2 text-body">
              <input
                type="radio"
                value="Specific"
                {...register('applies_to')}
                className="text-primary focus:ring-primary"
              />
              Specific clients
            </label>
          </div>
          {applies === 'Specific' && (
            <div className="max-h-40 overflow-y-auto border border-slate-200 rounded p-2 space-y-1">
              {clients.length === 0 && (
                <p className="text-small text-slate-500">No clients available</p>
              )}
              {clients.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-2 text-body text-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={selectedClients.includes(c.id)}
                    onChange={() =>
                      setSelectedClients(
                        selectedClients.includes(c.id)
                          ? selectedClients.filter((x) => x !== c.id)
                          : [...selectedClients, c.id]
                      )
                    }
                    className="rounded border-slate-300 text-primary focus:ring-primary"
                  />
                  {c.name}
                </label>
              ))}
            </div>
          )}
        </div>
        <Toggle
          checked={!!active}
          onChange={(v) => setValue('active', v)}
          label={active ? 'Active' : 'Inactive'}
          description="Only active rules are applied by the AI"
        />
      </form>
    </Modal>
  );
}

function ImportModal({ onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);

  const preview_ = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('dry_run', 'true');
      const res = await rulesApi.importExcel(fd);
      setPreview(res.data);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to parse file');
    } finally {
      setLoading(false);
    }
  };

  const confirm = async () => {
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      await rulesApi.importExcel(fd);
      toast.success('Rules imported');
      onImported?.();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to import rules');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={true}
      onClose={onClose}
      title="Import Rules from Excel"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {!preview ? (
            <Button
              onClick={preview_}
              disabled={!file || loading}
              loading={loading}
            >
              Preview
            </Button>
          ) : (
            <Button onClick={confirm} loading={loading}>
              Confirm Import
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <input
          type="file"
          accept=".xlsx"
          onChange={(e) => setFile(e.target.files?.[0])}
          className="block w-full text-body"
        />
        {preview && (
          <div>
            <p className="text-body text-slate-700 mb-2">
              Preview: {preview.items?.length ?? 0} rule(s) will be imported.
            </p>
            <div className="max-h-60 overflow-auto border border-slate-200 rounded">
              <table className="table-base text-small">
                <thead>
                  <tr>
                    <th>Description</th>
                    <th className="text-right">Hours</th>
                    <th>UoM</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.items?.map((it, i) => (
                    <tr key={i}>
                      <td>{it.description}</td>
                      <td className="text-right">{it.hours}</td>
                      <td>{it.uom}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function HistoryPanel({ rule, onClose, onReverted }) {
  const historyQ = useQuery({
    queryKey: ['rule-history', rule.id],
    queryFn: () => rulesApi.history(rule.id).then((r) => r.data),
  });

  const revertM = useMutation({
    mutationFn: (versionId) => rulesApi.revert(rule.id, versionId),
    onSuccess: () => {
      toast.success('Reverted to previous version');
      onReverted?.();
      onClose?.();
    },
    onError: () => toast.error('Failed to revert'),
  });

  return (
    <div
      className="fixed inset-0 z-40"
      role="dialog"
      aria-modal="true"
    >
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <aside className="absolute top-0 right-0 h-full w-full max-w-md bg-white shadow-xl flex flex-col">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-h3 text-slate-900">Version History</h3>
            <p className="text-small text-slate-500 truncate">{rule.description}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {historyQ.isLoading ? (
            <p className="text-body text-slate-500">Loading history…</p>
          ) : (historyQ.data?.items || []).length === 0 ? (
            <p className="text-body text-slate-500">No history yet.</p>
          ) : (
            historyQ.data.items.map((h) => (
              <div
                key={h.id}
                className="border border-slate-200 rounded-md p-3"
              >
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-body font-medium text-slate-900">
                      {h.user_name || 'Unknown'}
                    </p>
                    <p className="text-small text-slate-500">
                      {formatDateTime(h.timestamp)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={RotateCcw}
                    onClick={() => revertM.mutate(h.id)}
                    loading={revertM.isPending}
                  >
                    Revert
                  </Button>
                </div>
                <div className="text-small space-y-1">
                  {(h.changes || []).map((c, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="text-slate-500">{c.field}:</span>
                      <span className="text-error line-through">
                        {String(c.old_value)}
                      </span>
                      <ChevronRight className="h-3 w-3 text-slate-400" />
                      <span className="text-success">{String(c.new_value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
