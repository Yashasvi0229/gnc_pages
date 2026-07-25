import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Download,
  Mail,
  Printer,
  Copy,
  ArrowLeft,
  ZoomIn,
  ZoomOut,
  Maximize,
} from 'lucide-react';
import Button from '../components/common/Button';
import { Input, Textarea } from '../components/common/Input';
import Modal from '../components/common/Modal';
import Breadcrumb from '../components/common/Breadcrumb';
import StatusPill from '../components/common/StatusPill';
import { Skeleton } from '../components/common/LoadingSkeleton';
import { invoiceApi } from '../services/api';
import {
  formatCurrencyPrefixed,
  formatDate,
  formatDateTime,
} from '../utils/formatters';

/**
 * Screen 6 — Invoice Preview & Download (spec section 8)
 * Route: /invoices/:id/preview
 */
export default function InvoicePreview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [zoom, setZoom] = useState(100);
  const [emailModal, setEmailModal] = useState(false);
  const [emailPayload, setEmailPayload] = useState({
    to: '',
    subject: '',
    body: '',
  });

  const invoiceQ = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => invoiceApi.get(id).then((r) => r.data),
    onSuccess: (data) => {
      setEmailPayload({
        to: data.client_email || '',
        subject: `Invoice ${data.invoice_no} — ${data.client_name}`,
        body:
          `Dear ${data.client_name},\n\n` +
          `Please find attached invoice ${data.invoice_no} for ${data.insured_name}.\n\n` +
          `Total: ${formatCurrencyPrefixed(data.amount, data.currency)}\n\n` +
          `Regards,\nGNC Group`,
      });
    },
  });

  const download = async () => {
    try {
      const res = await invoiceApi.download(id);
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoiceQ.data?.invoice_no || 'invoice'}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Download started');
    } catch {
      toast.error('Failed to download');
    }
  };

  const emailM = useMutation({
    mutationFn: (payload) => invoiceApi.email(id, payload),
    onSuccess: () => {
      toast.success('Email sent');
      setEmailModal(false);
    },
    onError: (err) =>
      toast.error(err?.response?.data?.detail || 'Failed to send email'),
  });

  const duplicateM = useMutation({
    mutationFn: () => invoiceApi.duplicate(id),
    onSuccess: (res) => {
      toast.success('Draft created');
      navigate(`/invoices/review/${res.data.draft_id}`);
    },
    onError: () => toast.error('Failed to duplicate'),
  });

  if (invoiceQ.isLoading) {
    return (
      <div className="max-w-[1440px] mx-auto px-6 py-6">
        <Skeleton className="h-6 w-64 mb-2" />
        <Skeleton className="h-10 w-96 mb-6" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-4">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
          <div className="lg:col-span-2">
            <Skeleton className="h-[600px] w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (invoiceQ.isError) {
    return (
      <div className="max-w-2xl mx-auto p-8 text-center">
        <p className="text-body text-slate-600 mb-3">Failed to load invoice.</p>
        <Button onClick={() => invoiceQ.refetch()}>Retry</Button>
      </div>
    );
  }

  const inv = invoiceQ.data;

  // Spec 8.2: "Back to Edit" only if within 24 hours of approval
  const canBackToEdit =
    inv.approved_at &&
    Date.now() - new Date(inv.approved_at).getTime() < 24 * 60 * 60 * 1000 &&
    inv.draft_id;

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6">
      <Breadcrumb
        items={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Invoices', href: '/invoices' },
          { label: inv.invoice_no },
        ]}
      />

      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-2 rounded hover:bg-slate-100 text-slate-600"
            aria-label="Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-h1 text-slate-900">Invoice {inv.invoice_no}</h1>
          <StatusPill status={inv.status} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT COLUMN — Info Panel */}
        <div className="lg:col-span-1 space-y-4">
          {/* Invoice Summary Card */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-card p-5">
            <h3 className="text-h3 text-slate-900 mb-3">Summary</h3>
            <dl className="space-y-2 text-body">
              <SummaryRow label="Invoice #" value={inv.invoice_no} />
              <SummaryRow label="Date" value={formatDate(inv.invoice_date)} />
              <SummaryRow
                label="Amount"
                value={formatCurrencyPrefixed(inv.amount, inv.currency)}
                valueClass="font-semibold text-slate-900"
              />
              <div className="pt-2 border-t border-slate-100">
                <SummaryRow label="Client" value={inv.client_name} />
                <SummaryRow label="Insured" value={inv.insured_name} />
                <SummaryRow label="Claim #" value={inv.claim_no} />
              </div>
              {inv.approved_by && (
                <div className="pt-2 border-t border-slate-100">
                  <SummaryRow label="Approved by" value={inv.approved_by} />
                  <SummaryRow
                    label="Approved on"
                    value={formatDateTime(inv.approved_at)}
                  />
                </div>
              )}
            </dl>
          </div>

          {/* Actions Card — spec 8.2 */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-card p-5">
            <h3 className="text-h3 text-slate-900 mb-3">Actions</h3>
            <div className="space-y-2">
              <Button
                leftIcon={Download}
                onClick={download}
                fullWidth
                size="lg"
              >
                Download Excel
              </Button>
              <Button
                variant="secondary"
                leftIcon={Mail}
                fullWidth
                onClick={() => setEmailModal(true)}
              >
                Email to Client
              </Button>
              <Button
                variant="secondary"
                leftIcon={Printer}
                fullWidth
                onClick={() => window.print()}
              >
                Print
              </Button>
              <Button
                variant="secondary"
                leftIcon={Copy}
                fullWidth
                onClick={() => duplicateM.mutate()}
                loading={duplicateM.isPending}
              >
                Duplicate
              </Button>
              {canBackToEdit && (
                <Button
                  variant="ghost"
                  leftIcon={ArrowLeft}
                  fullWidth
                  onClick={() =>
                    navigate(`/invoices/review/${inv.draft_id}`)
                  }
                >
                  Back to Edit
                </Button>
              )}
            </div>
          </div>

          {/* Metadata Card */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-card p-5">
            <h3 className="text-h3 text-slate-900 mb-3">Metadata</h3>
            <dl className="space-y-2 text-body">
              <SummaryRow
                label="Emails processed"
                value={inv.emails_processed ?? '—'}
              />
              <SummaryRow
                label="Attachments"
                value={inv.attachments_count ?? '—'}
              />
              <SummaryRow
                label="AI confidence"
                value={
                  inv.ai_confidence != null ? `${inv.ai_confidence}%` : '—'
                }
              />
              <SummaryRow
                label="Manual overrides"
                value={inv.manual_overrides ?? '—'}
              />
            </dl>
          </div>
        </div>

        {/* RIGHT COLUMN — Invoice Preview */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-lg border border-slate-200 shadow-card overflow-hidden">
            {/* Zoom controls */}
            <div className="px-4 py-2 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <span className="text-small text-slate-600">Preview</span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setZoom(Math.max(50, zoom - 25))}
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600"
                  title="Zoom out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <select
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="text-small border border-slate-300 rounded px-2 py-1"
                >
                  <option value={50}>50%</option>
                  <option value={75}>75%</option>
                  <option value={100}>100%</option>
                  <option value={125}>125%</option>
                </select>
                <button
                  onClick={() => setZoom(Math.min(200, zoom + 25))}
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600"
                  title="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setZoom(100)}
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600"
                  title="Fit width"
                >
                  <Maximize className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              className="overflow-auto bg-slate-100 p-6"
              style={{ maxHeight: '80vh' }}
            >
              <div
                className="mx-auto bg-white shadow-lg"
                style={{
                  width: `${zoom}%`,
                  minWidth: '600px',
                  transformOrigin: 'top center',
                }}
              >
                {inv.preview_html ? (
                  <div
                    className="p-8 print:p-4"
                    dangerouslySetInnerHTML={{ __html: inv.preview_html }}
                  />
                ) : (
                  <InvoicePreviewFallback inv={inv} />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Email modal */}
      <Modal
        open={emailModal}
        onClose={() => setEmailModal(false)}
        title="Email invoice to client"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEmailModal(false)}>
              Cancel
            </Button>
            <Button
              leftIcon={Mail}
              loading={emailM.isPending}
              onClick={() => emailM.mutate(emailPayload)}
            >
              Send
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label="To"
            required
            value={emailPayload.to}
            onChange={(e) =>
              setEmailPayload({ ...emailPayload, to: e.target.value })
            }
          />
          <Input
            label="Subject"
            required
            value={emailPayload.subject}
            onChange={(e) =>
              setEmailPayload({ ...emailPayload, subject: e.target.value })
            }
          />
          <Textarea
            label="Message"
            rows={8}
            value={emailPayload.body}
            onChange={(e) =>
              setEmailPayload({ ...emailPayload, body: e.target.value })
            }
          />
          <p className="text-small text-slate-500">
            The Excel invoice will be attached automatically.
          </p>
        </div>
      </Modal>
    </div>
  );
}

function SummaryRow({ label, value, valueClass = 'text-slate-800' }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-small text-slate-500">{label}</dt>
      <dd className={`text-body ${valueClass}`}>{value}</dd>
    </div>
  );
}

// Fallback preview when backend doesn't provide preview_html
function InvoicePreviewFallback({ inv }) {
  return (
    <div className="p-8">
      <div className="flex items-start justify-between mb-8 pb-4 border-b border-slate-300">
        <div>
          <h2 className="text-2xl font-bold text-primary">GNC Group</h2>
          <p className="text-small text-slate-500">Invoice</p>
        </div>
        <div className="text-right">
          <p className="text-body font-semibold text-slate-900">
            {inv.invoice_no}
          </p>
          <p className="text-small text-slate-500">
            {formatDate(inv.invoice_date)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 mb-6">
        <div>
          <p className="text-small text-slate-500 uppercase mb-1">Bill To</p>
          <p className="text-body font-medium text-slate-900">
            {inv.client_name}
          </p>
          <p className="text-small text-slate-600">{inv.client_address}</p>
        </div>
        <div>
          <p className="text-small text-slate-500 uppercase mb-1">Insured</p>
          <p className="text-body font-medium text-slate-900">
            {inv.insured_name}
          </p>
          <p className="text-small text-slate-600">Claim #: {inv.claim_no}</p>
        </div>
      </div>

      {inv.line_items?.length > 0 && (
        <table className="w-full text-small mb-6">
          <thead>
            <tr className="border-b border-slate-300">
              <th className="text-left py-2">Date</th>
              <th className="text-left py-2">Description</th>
              <th className="text-right py-2">Hrs</th>
              <th className="text-right py-2">Rate</th>
              <th className="text-right py-2">Total</th>
            </tr>
          </thead>
          <tbody>
            {inv.line_items.map((it, i) => (
              <tr key={i} className="border-b border-slate-100">
                <td className="py-2">{formatDate(it.date)}</td>
                <td className="py-2">{it.description}</td>
                <td className="text-right py-2">{it.qty}</td>
                <td className="text-right py-2">${it.rate?.toFixed(2)}</td>
                <td className="text-right py-2 font-medium">
                  ${(it.qty * it.rate).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="flex justify-end">
        <div className="w-64 space-y-1 text-small">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatCurrencyPrefixed(inv.subtotal, inv.currency)}</span>
          </div>
          <div className="flex justify-between">
            <span>GST ({inv.gst_percent}%)</span>
            <span>{formatCurrencyPrefixed(inv.gst_value, inv.currency)}</span>
          </div>
          <div className="flex justify-between pt-1 border-t border-slate-300 font-bold text-base">
            <span>Grand Total</span>
            <span>{formatCurrencyPrefixed(inv.amount, inv.currency)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
