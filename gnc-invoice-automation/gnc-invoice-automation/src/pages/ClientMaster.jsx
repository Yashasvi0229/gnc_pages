import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Download,
  Upload,
  Building2,
} from 'lucide-react';
import Button from '../components/common/Button';
import { Input, Select, Textarea } from '../components/common/Input';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import Toggle from '../components/common/Toggle';
import EmptyState from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/LoadingSkeleton';
import useAuth from '../hooks/useAuth';
import useDebounce from '../hooks/useDebounce';
import { clientApi } from '../services/api';
import { clientFormSchema } from '../utils/validators';
import { Navigate } from 'react-router-dom';

/**
 * Screen 8 — Client Master (Admin) (spec section 10)
 * Route: /clients
 */
export default function ClientMaster() {
  const { isAdmin } = useAuth();
  // Admin-only page — gate first, mount the content component only when authorised.
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  return <ClientMasterInner />;
}

function ClientMasterInner() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [editing, setEditing] = useState(null); // null = closed, {} = new, {...} = edit
  const [deleting, setDeleting] = useState(null);
  const debouncedSearch = useDebounce(search, 300);

  const clientsQ = useQuery({
    queryKey: ['clients', debouncedSearch, statusFilter],
    queryFn: () =>
      clientApi
        .list({
          search: debouncedSearch || undefined,
          status: statusFilter === 'all' ? undefined : statusFilter,
        })
        .then((r) => r.data),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, active }) => clientApi.update(id, { active }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['clients'] });
    },
  });

  const deleteM = useMutation({
    mutationFn: (id) => clientApi.delete(id),
    onSuccess: () => {
      toast.success('Client deleted');
      qc.invalidateQueries({ queryKey: ['clients'] });
    },
    onError: (err) =>
      toast.error(
        err?.response?.data?.detail ||
          'Failed to delete client (invoices may be linked)'
      ),
  });

  const downloadTemplate = async (client) => {
    try {
      const res = await clientApi.get(client.id);
      // If backend exposes a signed URL, use it; otherwise fall back to id/template
      const url =
        res.data?.template_url ||
        `/api/clients/${client.id}/template/download`;
      const a = document.createElement('a');
      a.href = url;
      a.download = client.template_filename || 'template.xlsx';
      a.click();
    } catch {
      toast.error('Failed to download template');
    }
  };

  const clients = clientsQ.data?.items || [];

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-h1 text-slate-900">Client Master</h1>
          <p className="text-body text-slate-500 mt-1">
            Manage insurance clients and their billing configurations
          </p>
        </div>
        <Button leftIcon={Plus} onClick={() => setEditing({})}>
          Add New Client
        </Button>
      </div>

      {/* Filter bar */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-card p-4 mb-4 flex gap-3 items-end">
        <div className="flex-1 max-w-sm">
          <Input
            leftIcon={Search}
            placeholder="Search clients by name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-40"
        >
          <option value="all">All</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </Select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-card overflow-hidden">
        {clientsQ.isLoading ? (
          <TableSkeleton rows={5} cols={9} />
        ) : clients.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No clients yet"
            message="Add your first client to start creating invoices."
            action={
              <Button leftIcon={Plus} onClick={() => setEditing({})}>
                Add New Client
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Logo</th>
                  <th>Client Name</th>
                  <th className="text-right">Hourly Rate</th>
                  <th>GST %</th>
                  <th>Discount Terms</th>
                  <th>Template</th>
                  <th className="text-right">Total Invoices</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c.id}>
                    <td>
                      {c.logo_url ? (
                        <img
                          src={c.logo_url}
                          alt=""
                          className="h-8 w-8 rounded object-contain bg-slate-50"
                        />
                      ) : (
                        <div className="h-8 w-8 rounded bg-primary-50 text-primary flex items-center justify-center font-semibold text-small">
                          {c.name?.charAt(0)}
                        </div>
                      )}
                    </td>
                    <td>
                      <button
                        onClick={() => setEditing(c)}
                        className="font-semibold text-slate-900 hover:text-primary"
                      >
                        {c.name}
                      </button>
                      {c.company_legal_name && (
                        <p className="text-small text-slate-500">
                          {c.company_legal_name}
                        </p>
                      )}
                    </td>
                    <td className="text-right font-medium">
                      ${c.hourly_rate?.toFixed(2)} {c.currency}
                    </td>
                    <td>{c.gst_percent}%</td>
                    <td className="text-slate-600 max-w-[200px] truncate">
                      {c.discount_terms || '—'}
                    </td>
                    <td>
                      {c.template_filename ? (
                        <button
                          onClick={() => downloadTemplate(c)}
                          className="inline-flex items-center gap-1 text-primary hover:underline text-small"
                        >
                          <Download className="h-3 w-3" />
                          {c.template_filename}
                        </button>
                      ) : (
                        <span className="text-slate-400 text-small">
                          No template
                        </span>
                      )}
                    </td>
                    <td className="text-right">{c.total_invoices ?? 0}</td>
                    <td>
                      <Toggle
                        checked={c.active}
                        onChange={(v) =>
                          toggleActive.mutate({ id: c.id, active: v })
                        }
                      />
                    </td>
                    <td className="text-right">
                      <div className="flex items-center gap-1 justify-end">
                        <button
                          onClick={() => setEditing(c)}
                          className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                          title="Edit"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setDeleting(c)}
                          className="p-1.5 rounded hover:bg-red-50 text-error"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing !== null && (
        <ClientFormModal
          client={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ['clients'] });
          }}
        />
      )}

      <ConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          deleteM.mutate(deleting.id);
          setDeleting(null);
        }}
        title="Delete client?"
        message={
          deleting?.total_invoices > 0
            ? `${deleting.name} has ${deleting.total_invoices} linked invoice(s). Deletion will archive them.`
            : `This will delete ${deleting?.name}. This action cannot be undone.`
        }
        confirmText="Delete"
        loading={deleteM.isPending}
      />
    </div>
  );
}

// ============================================================================
// Add / Edit Client Modal — spec 10.2
// ============================================================================
function ClientFormModal({ client, onClose, onSaved }) {
  const isNew = !client?.id;
  const [logoFile, setLogoFile] = useState(null);
  const [templateFile, setTemplateFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
    setValue,
  } = useForm({
    resolver: zodResolver(clientFormSchema),
    defaultValues: {
      name: client?.name || '',
      company_legal_name: client?.company_legal_name || '',
      client_type: client?.client_type || 'Insurance Company',
      primary_contact_name: client?.primary_contact_name || '',
      email: client?.email || '',
      phone: client?.phone || '',
      address_line1: client?.address_line1 || '',
      address_line2: client?.address_line2 || '',
      hourly_rate: client?.hourly_rate ?? 0,
      currency: client?.currency || 'CAD',
      gst_percent: client?.gst_percent ?? 0,
      province: client?.province || '',
      discount_terms: client?.discount_terms || '',
      invoice_prefix: client?.invoice_prefix || '',
      invoice_start_number: client?.invoice_start_number ?? 1,
      reset_yearly: client?.reset_yearly || false,
      active: client?.active ?? true,
      notes: client?.notes || '',
    },
  });

  const active = watch('active');
  const resetYearly = watch('reset_yearly');

  const onSubmit = async (data) => {
    setSaving(true);
    try {
      let saved;
      if (isNew) {
        const res = await clientApi.create(data);
        saved = res.data;
      } else {
        const res = await clientApi.update(client.id, data);
        saved = res.data;
      }
      // Upload template file if provided
      if (templateFile) {
        const fd = new FormData();
        fd.append('file', templateFile);
        await clientApi.uploadTemplate(saved.id, fd);
      }
      toast.success(isNew ? 'Client created' : 'Client updated');
      onSaved?.();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to save client');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={true}
      onClose={onClose}
      title={isNew ? 'Add New Client' : `Edit ${client.name}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit(onSubmit)}
            loading={saving}
          >
            Save
          </Button>
        </>
      }
    >
      <form className="space-y-6" onSubmit={handleSubmit(onSubmit)}>
        {/* Basic Information */}
        <FormSection title="Basic Information">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Client Name"
              required
              {...register('name')}
              error={errors.name?.message}
            />
            <Input
              label="Company Legal Name"
              {...register('company_legal_name')}
            />
            <Select
              label="Client Type"
              {...register('client_type')}
              error={errors.client_type?.message}
            >
              <option>Insurance Company</option>
              <option>Adjuster</option>
              <option>Contractor</option>
              <option>Other</option>
            </Select>
            <FileDropInput
              label="Logo (optional)"
              accept="image/*"
              file={logoFile}
              onFile={setLogoFile}
            />
          </div>
        </FormSection>

        {/* Contact Information */}
        <FormSection title="Contact Information">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Primary Contact Name"
              {...register('primary_contact_name')}
            />
            <Input
              label="Email"
              type="email"
              {...register('email')}
              error={errors.email?.message}
            />
            <Input label="Phone" {...register('phone')} />
            <div />
            <Input label="Address Line 1" {...register('address_line1')} />
            <Input label="Address Line 2" {...register('address_line2')} />
          </div>
        </FormSection>

        {/* Billing Configuration */}
        <FormSection title="Billing Configuration">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Hourly Rate"
              type="number"
              step="0.01"
              min="0"
              required
              leftIcon={DollarIcon}
              {...register('hourly_rate')}
              error={errors.hourly_rate?.message}
            />
            <Select label="Currency" {...register('currency')}>
              <option>CAD</option>
              <option>USD</option>
              <option>INR</option>
            </Select>
            <Input
              label="GST %"
              type="number"
              step="0.01"
              min="0"
              {...register('gst_percent')}
              error={errors.gst_percent?.message}
            />
            <Select label="Province / State" {...register('province')}>
              <option value="">—</option>
              <option>AB</option>
              <option>BC</option>
              <option>MB</option>
              <option>NB</option>
              <option>NL</option>
              <option>NS</option>
              <option>NT</option>
              <option>NU</option>
              <option>ON</option>
              <option>PE</option>
              <option>QC</option>
              <option>SK</option>
              <option>YT</option>
            </Select>
            <div className="col-span-2">
              <Textarea
                label="Discount Terms"
                placeholder="e.g., 2% within 30 days"
                rows={2}
                {...register('discount_terms')}
              />
            </div>
          </div>
        </FormSection>

        {/* Invoice Template */}
        <FormSection title="Invoice Template">
          <FileDropInput
            label="Upload Template"
            required={isNew && !client?.template_filename}
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            file={templateFile}
            onFile={setTemplateFile}
            hint={
              client?.template_filename
                ? `Current: ${client.template_filename}. Upload a new file to replace.`
                : 'Template must be in GNC standard format'
            }
          />
        </FormSection>

        {/* Invoice Numbering */}
        <FormSection title="Invoice Numbering">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Prefix"
              placeholder='e.g., "WYN-" or "INV-"'
              {...register('invoice_prefix')}
            />
            <Input
              label="Starting Number"
              type="number"
              min="0"
              {...register('invoice_start_number')}
            />
            <div className="col-span-2">
              <Toggle
                checked={!!resetYearly}
                onChange={(v) => setValue('reset_yearly', v)}
                label="Reset yearly"
                description="Restart the invoice number counter at the beginning of each year"
              />
            </div>
          </div>
        </FormSection>

        {/* Status & Notes */}
        <FormSection title="Status & Notes">
          <div className="space-y-3">
            <Toggle
              checked={!!active}
              onChange={(v) => setValue('active', v)}
              label={active ? 'Active' : 'Inactive'}
              description="Only active clients appear in invoice creation"
            />
            <Textarea
              label="Internal Notes"
              placeholder="Not shown on invoices"
              rows={3}
              {...register('notes')}
            />
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}

function FormSection({ title, children }) {
  return (
    <div>
      <h4 className="text-body font-semibold text-slate-800 mb-2 pb-1 border-b border-slate-200">
        {title}
      </h4>
      {children}
    </div>
  );
}

function FileDropInput({ label, required, accept, file, onFile, hint }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = React.useRef();

  return (
    <div>
      <label className="block text-body font-medium text-slate-700 mb-1">
        {label} {required && <span className="text-error">*</span>}
      </label>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files[0];
          if (f) onFile(f);
        }}
        onClick={() => inputRef.current?.click()}
        className={`border-2 border-dashed rounded-md p-4 text-center cursor-pointer transition-colors ${
          dragging ? 'border-primary bg-primary-50' : 'border-slate-300 hover:border-primary'
        }`}
      >
        <Upload className="h-5 w-5 mx-auto text-slate-400 mb-1" />
        <p className="text-body text-slate-700">
          {file ? file.name : 'Drop file or click to upload'}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
          }}
        />
      </div>
      {hint && <p className="text-small text-slate-500 mt-1">{hint}</p>}
    </div>
  );
}

function DollarIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <line x1="12" y1="1" x2="12" y2="23" />
      <path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
    </svg>
  );
}
