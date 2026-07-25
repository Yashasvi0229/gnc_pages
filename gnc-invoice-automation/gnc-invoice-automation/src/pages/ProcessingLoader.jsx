import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Check,
  Loader2,
  Mail,
  Download as DownloadIcon,
  FileText,
  Brain,
  Calculator,
  FileSpreadsheet,
  Cloud,
  X,
  AlertCircle,
} from 'lucide-react';
import Button from '../components/common/Button';
import ConfirmModal from '../components/common/ConfirmModal';
import { jobApi } from '../services/api';
import { formatCurrencyPrefixed } from '../utils/formatters';

/**
 * Screen 4 — Processing Loader (spec section 6)
 * Route: /invoices/new/processing/:jobId
 *
 * Real-time progress via WebSocket, with polling fallback (spec 6.5).
 * Steps per spec 6.2:
 *   1. Connecting to Gmail
 *   2. Fetching Emails
 *   3. Processing Attachments
 *   4. Extracting Text (OCR)
 *   5. AI Analysis
 *   6. Applying Billing Rules
 *   7. Generating Draft Invoice
 */
const STEP_DEFS = [
  {
    key: 'connecting_gmail',
    label: 'Connecting to Gmail',
    defaultSub: 'Authenticating...',
    icon: Cloud,
  },
  {
    key: 'fetching_emails',
    label: 'Fetching Emails',
    defaultSub: '',
    icon: Mail,
  },
  {
    key: 'processing_attachments',
    label: 'Processing Attachments',
    defaultSub: '',
    icon: DownloadIcon,
  },
  {
    key: 'ocr',
    label: 'Extracting Text (OCR)',
    defaultSub: 'Processing scanned docs...',
    icon: FileText,
  },
  { key: 'ai_analysis', label: 'AI Analysis', defaultSub: '', icon: Brain },
  {
    key: 'billing_rules',
    label: 'Applying Billing Rules',
    defaultSub: 'Calculating hours...',
    icon: Calculator,
  },
  {
    key: 'generating_invoice',
    label: 'Generating Draft Invoice',
    defaultSub: 'Almost done...',
    icon: FileSpreadsheet,
  },
];

export default function ProcessingLoader() {
  const { jobId } = useParams();
  const navigate = useNavigate();

  const [job, setJob] = useState(null); // { status, progress, currentStep, steps, stats, estimatedRemaining }
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [pendingNav, setPendingNav] = useState(null);
  const wsRef = useRef(null);
  const pollRef = useRef(null);

  // Spec 6.3: Browser back — show warning modal
  useEffect(() => {
    const handler = (e) => {
      if (job?.status === 'PROCESSING' || job?.status === 'PENDING') {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [job?.status]);

  // Connect WebSocket + polling fallback (spec 6.5)
  useEffect(() => {
    let closed = false;

    const applyPayload = (data) => {
      if (closed) return;
      setJob(data);
      // Spec 6.3: auto-navigate on COMPLETED after 1 second
      if (data.status === 'COMPLETED' && data.draft_id) {
        setTimeout(() => {
          navigate(`/invoices/review/${data.draft_id}`, { replace: true });
        }, 1000);
      }
    };

    const startPolling = () => {
      // Spec 6.5: fallback poll every 2 seconds
      pollRef.current = setInterval(async () => {
        try {
          const res = await jobApi.get(jobId);
          applyPayload(res.data);
          if (
            res.data.status === 'COMPLETED' ||
            res.data.status === 'FAILED' ||
            res.data.status === 'CANCELLED'
          ) {
            clearInterval(pollRef.current);
          }
        } catch {
          /* silent retry */
        }
      }, 2000);
    };

    try {
      // Try WebSocket first (spec 6.5)
      const ws = new WebSocket(jobApi.wsUrl(jobId));
      wsRef.current = ws;
      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          applyPayload(data);
        } catch {
          /* ignore */
        }
      };
      ws.onerror = () => {
        try {
          ws.close();
        } catch (_e) {
          /* already closed */
        }
        startPolling();
      };
      ws.onclose = () => {
        // If not completed yet, ensure polling continues
        if (!job || (job.status !== 'COMPLETED' && job.status !== 'CANCELLED')) {
          if (!pollRef.current) startPolling();
        }
      };
    } catch {
      startPolling();
    }

    // Fetch once immediately (in case WS is slow to attach)
    jobApi
      .get(jobId)
      .then((r) => applyPayload(r.data))
      .catch(() => {});

    return () => {
      closed = true;
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch (_e) {
          /* already closed */
        }
      }
      if (pollRef.current) clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  const handleCancel = async () => {
    try {
      await jobApi.cancel(jobId);
      toast.success('Processing cancelled');
      navigate('/invoices/new', { replace: true });
    } catch {
      toast.error('Failed to cancel');
    }
  };

  // Derive per-step statuses. Backend is expected to send an ordered array of
  // step objects each shaped { key, status, sub_text }. If not provided, fall
  // back to a linear derivation from `currentStep` (0-based index).
  const currentIdx = job?.current_step_index ?? -1;
  const steps = STEP_DEFS.map((def, i) => {
    const remote = job?.steps?.find((s) => s.key === def.key);
    const status =
      remote?.status ??
      (job?.status === 'FAILED' && i === currentIdx
        ? 'failed'
        : i < currentIdx
        ? 'complete'
        : i === currentIdx
        ? 'active'
        : 'pending');
    return {
      ...def,
      status,
      subText: remote?.sub_text ?? def.defaultSub,
    };
  });

  const progress = Math.round(job?.progress ?? 0);
  const failedStep = steps.find((s) => s.status === 'failed');

  return (
    <div className="max-w-2xl mx-auto px-6 py-8">
      <div className="text-center mb-8">
        <h1 className="text-h1 text-slate-900">Processing Your Request</h1>
        <p className="text-body text-slate-500 mt-1">
          Please wait while we fetch and analyze your claim data
        </p>
      </div>

      <div className="bg-white rounded-lg shadow-card border border-slate-200 p-8">
        {/* Circular progress ring — spec 6.2 */}
        <div className="flex justify-center mb-6">
          <CircularProgress percent={progress} />
        </div>

        {/* Step timeline — spec 6.2 */}
        <div className="space-y-3">
          {steps.map((step, i) => (
            <StepRow
              key={step.key}
              step={step}
              isLast={i === steps.length - 1}
            />
          ))}
        </div>

        {/* Real-time stats box — spec 6.2 */}
        {job?.stats && (
          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3 pt-6 border-t border-slate-200">
            <StatMini
              label="Emails Fetched"
              value={job.stats.emails_fetched ?? 0}
            />
            <StatMini
              label="Attachments"
              value={job.stats.attachments_processed ?? 0}
            />
            <StatMini
              label="Billable Items"
              value={job.stats.billable_items ?? 0}
            />
            <StatMini
              label="Estimated Total"
              value={formatCurrencyPrefixed(job.stats.estimated_total ?? 0)}
            />
          </div>
        )}

        {/* Time remaining */}
        {job?.status === 'PROCESSING' && job?.estimated_remaining_seconds != null && (
          <p className="text-center text-small text-slate-500 mt-4">
            Estimated time remaining: {job.estimated_remaining_seconds} seconds
          </p>
        )}

        {/* Error state (spec 6.4) */}
        {job?.status === 'FAILED' && (
          <div className="mt-6 rounded-md bg-red-50 border border-error/20 p-4 flex gap-3">
            <AlertCircle className="h-5 w-5 text-error shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-body font-medium text-error">
                {failedStep ? `${failedStep.label} failed` : 'Processing failed'}
              </p>
              <p className="text-small text-slate-600 mt-0.5">
                {job.error_message || 'An unexpected error occurred.'}
              </p>
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => navigate('/invoices/new')}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={() => window.location.reload()}
                >
                  Retry
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Partial success warning (spec 6.4) */}
        {job?.status === 'PARTIAL_SUCCESS' && (
          <div className="mt-6 rounded-md bg-yellow-50 border border-warning/30 p-4">
            <p className="text-body font-medium text-yellow-800">
              Some items could not be processed
            </p>
            <p className="text-small text-slate-600 mt-0.5">
              {job.warning_message ||
                'You can proceed with what worked or retry the failed items.'}
            </p>
            <div className="mt-3">
              <Button
                size="sm"
                onClick={() =>
                  job.draft_id && navigate(`/invoices/review/${job.draft_id}`)
                }
              >
                Proceed to Review
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Cancel button — spec 6.2 */}
      {(job?.status === 'PROCESSING' || job?.status === 'PENDING' || !job) && (
        <div className="mt-4 text-center">
          <button
            onClick={() => setConfirmCancel(true)}
            className="text-body text-error hover:underline font-medium"
          >
            Cancel Processing
          </button>
        </div>
      )}

      <ConfirmModal
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={handleCancel}
        title="Cancel processing?"
        message="This will stop the current job. Any progress will be lost."
        confirmText="Yes, cancel"
        cancelText="Keep going"
      />

      <ConfirmModal
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        onConfirm={() => {
          setConfirmLeave(false);
          if (pendingNav) navigate(pendingNav);
        }}
        title="Leave this page?"
        message="Processing will continue in background. Leave anyway?"
        confirmText="Leave"
        cancelText="Stay"
      />
    </div>
  );
}

function CircularProgress({ percent }) {
  const size = 140;
  const stroke = 10;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (percent / 100) * circumference;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          stroke="#E2E8F0"
          fill="transparent"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          stroke="#1F4E79"
          fill="transparent"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 0.5s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-h1 text-primary font-bold">{percent}%</span>
      </div>
    </div>
  );
}

function StepRow({ step, isLast }) {
  const iconMap = {
    complete: (
      <div className="h-8 w-8 rounded-full bg-success flex items-center justify-center text-white">
        <Check className="h-4 w-4" />
      </div>
    ),
    active: (
      <div className="h-8 w-8 rounded-full bg-primary-50 flex items-center justify-center text-primary">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
    ),
    pending: (
      <div className="h-8 w-8 rounded-full border-2 border-slate-200 flex items-center justify-center text-slate-300">
        <step.icon className="h-4 w-4" />
      </div>
    ),
    failed: (
      <div className="h-8 w-8 rounded-full bg-error flex items-center justify-center text-white">
        <X className="h-4 w-4" />
      </div>
    ),
  };

  const textClass = {
    complete: 'text-slate-500',
    active: 'text-primary font-semibold',
    pending: 'text-slate-400',
    failed: 'text-error font-semibold',
  }[step.status];

  return (
    <div className="flex items-start gap-3 relative">
      {!isLast && (
        <span className="absolute left-4 top-8 bottom-0 w-px bg-slate-200" />
      )}
      <div className="relative z-10">{iconMap[step.status]}</div>
      <div className="flex-1 pt-1">
        <p className={`text-body ${textClass}`}>{step.label}</p>
        {step.subText && (
          <p className="text-small text-slate-500 mt-0.5">{step.subText}</p>
        )}
      </div>
    </div>
  );
}

function StatMini({ label, value }) {
  return (
    <div>
      <p className="text-small text-slate-500">{label}</p>
      <p className="text-body font-semibold text-slate-900 mt-0.5">{value}</p>
    </div>
  );
}
