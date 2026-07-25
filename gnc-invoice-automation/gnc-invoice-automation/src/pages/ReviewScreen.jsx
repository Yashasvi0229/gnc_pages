import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Search,
  Check,
  AlertTriangle,
  Save,
  X,
} from 'lucide-react';
import Button from '../components/common/Button';
import { Input, Select, Textarea } from '../components/common/Input';
import EmptyState from '../components/common/EmptyState';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import EmailCard from '../components/invoice/EmailCard';
import LineItemsTable from '../components/invoice/LineItemsTable';
import TotalsBox from '../components/invoice/TotalsBox';
import { Skeleton } from '../components/common/LoadingSkeleton';
import useAutoSave from '../hooks/useAutoSave';
import useDebounce from '../hooks/useDebounce';
import { draftApi, rulesApi } from '../services/api';
import { formatRelative } from '../utils/formatters';

/**
 * Screen 5 — Review Screen (Split View) (spec section 7)
 * Route: /invoices/review/:draftId
 * The most important screen per spec.
 */
export default function ReviewScreen() {
  const { draftId } = useParams();
  const navigate = useNavigate();

  const [draft, setDraft] = useState(null);
  const [filter, setFilter] = useState('all'); // all | billable | non-billable | flagged
  const [emailSearch, setEmailSearch] = useState('');
  const [sortBy, setSortBy] = useState('date_desc');
  const [rejectModal, setRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [attachmentModal, setAttachmentModal] = useState(null);

  const debouncedSearch = useDebounce(emailSearch, 300);

  // Load draft (spec 7.8)
  const draftQ = useQuery({
    queryKey: ['draft', draftId],
    queryFn: () => draftApi.get(draftId).then((r) => r.data),
  });

  // Load billing rules for category dropdown
  const rulesQ = useQuery({
    queryKey: ['rules'],
    queryFn: () => rulesApi.list().then((r) => r.data),
  });

  // Sync draft into local state when loaded
  useEffect(() => {
    if (draftQ.data) setDraft(draftQ.data);
  }, [draftQ.data]);

  // Auto-save (spec 7.8: PATCH /api/drafts/:draftId, debounce 1s)
  const { status: saveStatus, lastSavedAt } = useAutoSave(
    draft,
    async (data) => {
      await draftApi.patch(draftId, sanitiseDraftForSave(data));
    },
    1000
  );

  // Approve mutation
  const approveM = useMutation({
    mutationFn: () => draftApi.approve(draftId),
    onSuccess: (res) => {
      toast.success('Invoice generated');
      navigate(`/invoices/${res.data.invoice_id}/preview`, { replace: true });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.detail || 'Failed to approve');
    },
  });

  // Reject mutation
  const rejectM = useMutation({
    mutationFn: (reason) => draftApi.reject(draftId, reason),
    onSuccess: () => {
      toast.success('Invoice rejected');
      navigate('/dashboard', { replace: true });
    },
    onError: () => toast.error('Failed to reject'),
  });

  // Warn about unsaved changes (spec 7.8)
  useEffect(() => {
    const handler = (e) => {
      if (saveStatus === 'saving') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [saveStatus]);

  // Derived: filter+search emails
  const filteredEmails = useMemo(() => {
    if (!draft) return [];
    let arr = draft.emails || [];
    if (filter === 'billable') arr = arr.filter((e) => e.classification === 'Billable');
    if (filter === 'non-billable')
      arr = arr.filter((e) => e.classification === 'Non-Billable');
    if (filter === 'flagged') arr = arr.filter((e) => e.classification === 'Flagged');
    const q = debouncedSearch.trim().toLowerCase();
    if (q) {
      arr = arr.filter(
        (e) =>
          e.subject?.toLowerCase().includes(q) ||
          e.from_name?.toLowerCase().includes(q) ||
          e.from_email?.toLowerCase().includes(q) ||
          e.body?.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'date_desc')
      arr = [...arr].sort((a, b) => new Date(b.date) - new Date(a.date));
    if (sortBy === 'date_asc')
      arr = [...arr].sort((a, b) => new Date(a.date) - new Date(b.date));
    if (sortBy === 'confidence') {
      const w = { High: 3, Medium: 2, Low: 1 };
      arr = [...arr].sort((a, b) => (w[b.confidence] || 0) - (w[a.confidence] || 0));
    }
    if (sortBy === 'category')
      arr = [...arr].sort((a, b) => (a.category || '').localeCompare(b.category || ''));
    return arr;
  }, [draft, filter, debouncedSearch, sortBy]);

  // Counts for filter tabs
  const counts = useMemo(() => {
    if (!draft) return { all: 0, billable: 0, non_billable: 0, flagged: 0 };
    const emails = draft.emails || [];
    return {
      all: emails.length,
      billable: emails.filter((e) => e.classification === 'Billable').length,
      non_billable: emails.filter((e) => e.classification === 'Non-Billable').length,
      flagged: emails.filter((e) => e.classification === 'Flagged').length,
    };
  }, [draft]);

  const flaggedCount = counts.flagged;

  // Duplicate warning check (spec 7.7)
  const hasDuplicate = draft?.duplicate_warning?.overlap_detected;

  // Line item totals
  const subtotal = useMemo(() => {
    if (!draft) return 0;
    return (draft.line_items || []).reduce(
      (acc, it) => acc + (Number(it.qty) || 0) * (Number(it.rate) || 0),
      0
    );
  }, [draft]);

  // Handlers
  const handleEmailOverride = (payload) => {
    setDraft((prev) => ({
      ...prev,
      emails: prev.emails.map((e) =>
        e.id === payload.id
          ? payload.reset
            ? {
                ...e,
                category: e.ai_category,
                hours: e.ai_hours,
                classification: e.ai_classification,
                user_notes: '',
                overridden: false,
              }
            : { ...e, ...payload, overridden: true }
          : e
      ),
    }));
  };

  const handleLineItemsChange = (items) => {
    setDraft((prev) => ({ ...prev, line_items: items }));
  };

  const handleAddLineItem = () => {
    const newItem = {
      id: `local-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      description: '',
      category: '',
      qty: 0,
      rate: draft?.client?.hourly_rate || 0,
      section: 'Section 1',
      source: 'manual',
    };
    setDraft((prev) => ({
      ...prev,
      line_items: [...(prev.line_items || []), newItem],
    }));
  };

  const handleDeleteLineItem = (id) => {
    if (!confirm('Delete this line item?')) return;
    setDraft((prev) => ({
      ...prev,
      line_items: (prev.line_items || []).filter((it) => it.id !== id),
    }));
  };

  const validateForApproval = () => {
    if (!draft) return 'Draft not loaded';
    if (!draft.invoice_no) return 'Invoice number is required';
    if (!draft.client?.name) return 'Client name is required';
    if (!draft.insured?.name) return 'Insured name is required';
    if (!(draft.line_items || []).length) return 'At least one line item is required';
    for (const it of draft.line_items) {
      if (!it.description) return 'All line items must have a description';
      if (!it.category) return 'All line items must have a category';
      if (!(it.qty > 0)) return 'All line items must have hours > 0';
    }
    return null;
  };

  const handleApproveClick = () => {
    const err = validateForApproval();
    if (err) {
      toast.error(err);
      return;
    }
    setConfirmApprove(true);
  };

  // Progress bar (spec 7.2: "12 of 15 items reviewed")
  const reviewedCount = useMemo(() => {
    if (!draft) return 0;
    return (draft.emails || []).filter(
      (e) => e.reviewed || e.overridden
    ).length;
  }, [draft]);

  if (draftQ.isLoading || !draft) {
    return <ReviewSkeleton />;
  }

  if (draftQ.isError) {
    return (
      <div className="max-w-2xl mx-auto p-8 text-center">
        <p className="text-body text-slate-600 mb-3">Failed to load draft.</p>
        <Button onClick={() => draftQ.refetch()}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col bg-slate-100">
      {/* Top bar per spec 7.2 */}
      <div className="h-14 bg-white border-b border-slate-200 px-4 flex items-center gap-4 shrink-0">
        <button
          onClick={() => navigate(-1)}
          className="p-2 rounded hover:bg-slate-100 text-slate-600"
          aria-label="Back"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-h3 text-slate-900">
          Draft: <span className="text-primary">{draft.invoice_no}</span>
        </h1>

        {/* Progress indicator */}
        <div className="flex-1 flex items-center justify-center gap-3 max-w-md">
          <span className="text-small text-slate-600">
            {reviewedCount} of {(draft.emails || []).length} items reviewed
          </span>
          <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all"
              style={{
                width: `${
                  (draft.emails || []).length
                    ? (reviewedCount / draft.emails.length) * 100
                    : 0
                }%`,
              }}
            />
          </div>
        </div>

        {/* Auto-save indicator */}
        <SaveIndicator status={saveStatus} lastSavedAt={lastSavedAt} />
      </div>

      {/* Duplicate warning banner (spec 7.7) */}
      {hasDuplicate && (
        <div className="bg-yellow-50 border-b border-warning/30 px-4 py-2 text-body text-yellow-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4" />
          <span>
            The billing period overlaps with an existing invoice (
            {draft.duplicate_warning.existing_invoice_no}). Please review before
            approving.
          </span>
        </div>
      )}

      {/* Split view */}
      <div className="flex-1 flex overflow-hidden">
        {/* LEFT PANEL — Emails & Attachments (spec 7.3) */}
        <div className="w-1/2 flex flex-col border-r border-slate-200 bg-slate-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-white">
            <h2 className="text-h3 text-slate-900">Source Data</h2>
            <p className="text-small text-slate-500">
              {(draft.emails || []).length} emails,{' '}
              {(draft.emails || []).reduce(
                (a, e) => a + (e.attachments?.length || 0),
                0
              )}{' '}
              attachments processed
            </p>
          </div>

          {/* Filter tabs — sticky */}
          <div className="px-4 pt-3 pb-2 border-b border-slate-200 bg-white sticky top-0 z-10">
            <div className="flex gap-1 mb-3 flex-wrap">
              <FilterTab
                active={filter === 'all'}
                onClick={() => setFilter('all')}
                label={`All (${counts.all})`}
              />
              <FilterTab
                active={filter === 'billable'}
                onClick={() => setFilter('billable')}
                label={`Billable (${counts.billable})`}
              />
              <FilterTab
                active={filter === 'non-billable'}
                onClick={() => setFilter('non-billable')}
                label={`Non-Billable (${counts.non_billable})`}
              />
              <FilterTab
                active={filter === 'flagged'}
                onClick={() => setFilter('flagged')}
                label={`Flagged for Review (${counts.flagged})`}
              />
            </div>
            <div className="flex gap-2">
              <Input
                leftIcon={Search}
                placeholder="Search emails by subject, sender, or content"
                value={emailSearch}
                onChange={(e) => setEmailSearch(e.target.value)}
                className="flex-1"
              />
              <Select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-52"
              >
                <option value="date_desc">Date (newest first)</option>
                <option value="date_asc">Date (oldest first)</option>
                <option value="confidence">Confidence</option>
                <option value="category">Category</option>
              </Select>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {filteredEmails.length === 0 ? (
              <EmptyState
                title="No matches"
                message="No emails match this filter. Try changing filters."
              />
            ) : (
              filteredEmails.map((email) => (
                <EmailCard
                  key={email.id}
                  email={email}
                  categories={rulesQ.data?.items || []}
                  onOverride={handleEmailOverride}
                  onOpenAttachment={setAttachmentModal}
                />
              ))
            )}
          </div>
        </div>

        {/* RIGHT PANEL — Draft Invoice (spec 7.4) */}
        <div className="w-1/2 flex flex-col bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-h3 text-slate-900">Draft Invoice</h2>
              <p className="text-small text-slate-500">
                Using {draft.client?.name} Template ($
                {draft.client?.hourly_rate?.toFixed(2)}/hr)
              </p>
            </div>
            <button className="text-small text-primary hover:underline">
              Change Template
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Invoice Meta Card */}
            <SectionCard title="Invoice Details">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Invoice #"
                  value={draft.invoice_no || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, invoice_no: e.target.value })
                  }
                />
                <Input
                  label="Invoice Date"
                  type="date"
                  value={draft.invoice_date || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, invoice_date: e.target.value })
                  }
                />
                <Input
                  label="GNC File #"
                  value={draft.gnc_file_no || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, gnc_file_no: e.target.value })
                  }
                />
              </div>
            </SectionCard>

            {/* Client Details Card */}
            <SectionCard title="Client Details">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Client Name"
                  value={draft.client?.name || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      client: { ...draft.client, name: e.target.value },
                    })
                  }
                />
                <Input
                  label="Company Name"
                  value={draft.client?.company_name || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      client: { ...draft.client, company_name: e.target.value },
                    })
                  }
                />
                <Input
                  label="Address Line 1"
                  value={draft.client?.address_line1 || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      client: { ...draft.client, address_line1: e.target.value },
                    })
                  }
                />
                <Input
                  label="Address Line 2"
                  value={draft.client?.address_line2 || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      client: { ...draft.client, address_line2: e.target.value },
                    })
                  }
                />
                <div className="col-span-2">
                  <Input
                    label="Email"
                    type="email"
                    value={draft.client?.email || ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        client: { ...draft.client, email: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
            </SectionCard>

            {/* Insured Details */}
            <SectionCard title="Insured Details">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="File Name (Insured)"
                  value={draft.insured?.name || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      insured: { ...draft.insured, name: e.target.value },
                    })
                  }
                />
                <Input
                  label="Address Line 1"
                  value={draft.insured?.address_line1 || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      insured: { ...draft.insured, address_line1: e.target.value },
                    })
                  }
                />
                <Input
                  label="Address Line 2"
                  value={draft.insured?.address_line2 || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      insured: { ...draft.insured, address_line2: e.target.value },
                    })
                  }
                />
              </div>
            </SectionCard>

            {/* Loss Detail */}
            <SectionCard title="Loss Detail">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={
                    draft.client?.name?.toLowerCase().includes('wynward')
                      ? 'Wynward Claim #'
                      : 'Claim #'
                  }
                  value={draft.claim_no || ''}
                  onChange={(e) => setDraft({ ...draft, claim_no: e.target.value })}
                />
                <Input
                  label="Date of Loss"
                  type="date"
                  value={draft.date_of_loss || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, date_of_loss: e.target.value })
                  }
                />
                <Select
                  label="Loss Type"
                  value={draft.loss_type || ''}
                  onChange={(e) => setDraft({ ...draft, loss_type: e.target.value })}
                >
                  <option value="">Select</option>
                  <option>Fire</option>
                  <option>Water</option>
                  <option>Hail</option>
                  <option>Wind</option>
                  <option>Theft</option>
                  <option>Vandalism</option>
                  <option>Other</option>
                </Select>
                <Input
                  label="File Type"
                  value={draft.file_type || ''}
                  onChange={(e) => setDraft({ ...draft, file_type: e.target.value })}
                />
              </div>
            </SectionCard>

            {/* Line items */}
            <SectionCard title="Line Items">
              <LineItemsTable
                items={draft.line_items || []}
                categories={rulesQ.data?.items || []}
                onChange={handleLineItemsChange}
                onAdd={handleAddLineItem}
                onDelete={handleDeleteLineItem}
              />
            </SectionCard>

            {/* Totals */}
            <TotalsBox
              subtotal={subtotal}
              gstPercent={draft.gst_percent ?? draft.client?.gst_percent ?? 0}
              onGstPercentChange={(v) => setDraft({ ...draft, gst_percent: v })}
              discount={draft.discount || 0}
              discountLabel={draft.discount_label}
              currency={draft.currency || draft.client?.currency || 'CAD'}
              onCurrencyChange={(v) => setDraft({ ...draft, currency: v })}
            />

            {/* Notes */}
            <SectionCard title="Notes">
              <Textarea
                placeholder="Any special comments or notes"
                rows={3}
                value={draft.notes || ''}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              />
            </SectionCard>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar (spec 7.5) */}
      <div className="h-18 bg-white border-t border-slate-200 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 text-small text-slate-500">
          <SaveIndicator status={saveStatus} lastSavedAt={lastSavedAt} inline />
        </div>
        {flaggedCount > 0 && (
          <div className="text-body text-flagged font-medium flex items-center gap-1">
            <AlertTriangle className="h-4 w-4" />
            {flaggedCount} item{flaggedCount !== 1 && 's'} flagged for review
          </div>
        )}
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            leftIcon={Save}
            onClick={async () => {
              try {
                await draftApi.patch(draftId, sanitiseDraftForSave(draft));
                toast.success('Draft saved');
              } catch {
                toast.error('Failed to save draft');
              }
            }}
          >
            Save as Draft
          </Button>
          <Button variant="dangerText" onClick={() => setRejectModal(true)}>
            Reject Invoice
          </Button>
          <Button variant="success" size="lg" onClick={handleApproveClick}>
            Approve & Generate Invoice
          </Button>
        </div>
      </div>

      {/* Reject modal (spec 7.6) */}
      <Modal
        open={rejectModal}
        onClose={() => setRejectModal(false)}
        title="Reject invoice"
        subtitle="Please provide a reason for rejection"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectModal(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={!rejectReason.trim()}
              loading={rejectM.isPending}
              onClick={() => rejectM.mutate(rejectReason.trim())}
            >
              Reject
            </Button>
          </>
        }
      >
        <Textarea
          label="Reason"
          rows={4}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="Explain why this draft is being rejected"
        />
      </Modal>

      {/* Approve confirm modal (spec 7.6) */}
      <ConfirmModal
        open={confirmApprove}
        onClose={() => setConfirmApprove(false)}
        onConfirm={() => {
          setConfirmApprove(false);
          approveM.mutate();
        }}
        title="Approve and generate invoice?"
        message={`Grand total: $${(
          subtotal +
          (subtotal * (draft.gst_percent || 0)) / 100 -
          (draft.discount || 0)
        ).toFixed(2)} ${
          draft.currency || 'CAD'
        }. Once approved, the Excel invoice will be generated.`}
        confirmText="Approve & Generate"
        variant="success"
        loading={approveM.isPending}
      />

      {/* Attachment preview modal */}
      <Modal
        open={!!attachmentModal}
        onClose={() => setAttachmentModal(null)}
        title={attachmentModal?.filename}
        size="lg"
      >
        {attachmentModal && (
          <div>
            <a
              href={attachmentModal.download_url}
              download
              className="text-small text-primary hover:underline mb-3 inline-block"
            >
              Download attachment
            </a>
            {/(png|jpg|jpeg|gif|webp)$/i.test(
              attachmentModal.filename || ''
            ) ? (
              <img
                src={attachmentModal.download_url}
                alt=""
                className="max-w-full rounded"
              />
            ) : (
              <div className="rounded border border-slate-200 p-4 bg-slate-50 text-slate-600 text-small">
                Preview unavailable for this file type. Use the download link
                above.
              </div>
            )}
            {attachmentModal.ai_summary && (
              <div className="mt-4 rounded-md bg-primary-50 border border-primary-100 p-3">
                <p className="text-small font-medium text-primary mb-1">
                  AI Summary
                </p>
                <p className="text-small text-slate-700">
                  {attachmentModal.ai_summary}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function SectionCard({ title, children }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <h3 className="text-body font-semibold text-slate-800 mb-3">{title}</h3>
      {children}
    </div>
  );
}

function FilterTab({ active, onClick, label }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 text-small rounded-md font-medium transition-colors ${
        active
          ? 'bg-primary text-white'
          : 'text-slate-600 hover:bg-slate-100'
      }`}
    >
      {label}
    </button>
  );
}

function SaveIndicator({ status, lastSavedAt, inline = false }) {
  let text = '';
  let icon = null;
  if (status === 'saving') {
    text = 'Saving…';
    icon = <span className="inline-block h-2 w-2 rounded-full bg-primary animate-pulse" />;
  } else if (status === 'saved') {
    text = lastSavedAt ? `All changes saved ${formatRelative(lastSavedAt)}` : 'All changes saved';
    icon = <Check className="h-3.5 w-3.5 text-success" />;
  } else if (status === 'error') {
    text = 'Save failed — will retry';
    icon = <X className="h-3.5 w-3.5 text-error" />;
  } else {
    text = 'Ready';
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-small ${
        inline ? 'text-slate-500' : 'text-slate-600'
      }`}
    >
      {icon}
      {text}
    </span>
  );
}

function ReviewSkeleton() {
  return (
    <div className="h-[calc(100vh-64px)] flex">
      <div className="w-1/2 border-r border-slate-200 p-4 space-y-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
      <div className="w-1/2 p-4 space-y-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-60 w-full" />
      </div>
    </div>
  );
}

function sanitiseDraftForSave(d) {
  // Strip transient client-only fields before sending PATCH
  const { emails, line_items, ...rest } = d;
  return {
    ...rest,
    emails: (emails || []).map(({ body, attachments, ...e }) => e),
    line_items,
  };
}
