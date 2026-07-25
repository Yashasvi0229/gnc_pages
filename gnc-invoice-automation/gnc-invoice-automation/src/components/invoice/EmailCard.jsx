import React, { useState } from 'react';
import clsx from 'clsx';
import {
  ChevronDown,
  ChevronUp,
  Paperclip,
  FileText,
  FileSpreadsheet,
  File,
  Image as ImageIcon,
  ExternalLink,
  RotateCcw,
  Save,
} from 'lucide-react';
import Button from '../common/Button';
import { Input, Select, Textarea } from '../common/Input';
import Toggle from '../common/Toggle';
import { formatDateTime, formatFileSize, truncate } from '../../utils/formatters';

/**
 * EmailCard per spec 7.3.
 * Collapsed view = 5 rows: from | subject | AI summary | tags | suggested billing
 * Expanded view = full email body + attachments + AI reasoning + override section
 */
export default function EmailCard({
  email,
  categories = [],
  onOverride,
  onOpenAttachment,
}) {
  const [expanded, setExpanded] = useState(false);
  const [override, setOverride] = useState(false);
  const [category, setCategory] = useState(email.category || '');
  const [hoursOverride, setHoursOverride] = useState(email.hours || '');
  const [markedBillable, setMarkedBillable] = useState(
    email.classification === 'Billable'
  );
  const [notes, setNotes] = useState(email.user_notes || '');

  // Color strip per spec 7.3
  const stripColor = {
    Billable: 'bg-success',
    'Non-Billable': 'bg-slate-400',
    Flagged: 'bg-flagged',
  }[email.classification] || 'bg-slate-300';

  const confidenceStyle = {
    High: 'bg-green-100 text-green-700',
    Medium: 'bg-yellow-100 text-yellow-700',
    Low: 'bg-red-100 text-red-700',
  }[email.confidence] || 'bg-slate-100 text-slate-700';

  const confidenceDot = {
    High: 'bg-success',
    Medium: 'bg-warning',
    Low: 'bg-error',
  }[email.confidence];

  const handleSave = () => {
    onOverride?.({
      id: email.id,
      category,
      hours: hoursOverride ? Number(hoursOverride) : null,
      classification: markedBillable ? 'Billable' : 'Non-Billable',
      user_notes: notes,
    });
    setOverride(false);
  };

  const handleResetToAI = () => {
    setCategory(email.ai_category || email.category || '');
    setHoursOverride(email.ai_hours || email.hours || '');
    setMarkedBillable(email.ai_classification === 'Billable');
    setNotes('');
    onOverride?.({
      id: email.id,
      reset: true,
    });
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-card">
      <div className="flex">
        {/* Left color strip */}
        <div className={clsx('w-1 shrink-0', stripColor)} />

        <div className="flex-1 p-4">
          {/* Row 1: From + date + expand */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-body font-medium text-slate-900 truncate">
                {email.from_name || email.from_email}
              </p>
              <p className="text-small text-slate-500 truncate">
                {email.from_email}
              </p>
            </div>
            <div className="text-small text-slate-500 shrink-0">
              {formatDateTime(email.date)}
            </div>
            <button
              onClick={() => setExpanded(!expanded)}
              className="p-1 rounded hover:bg-slate-100 text-slate-500"
              aria-label={expanded ? 'Collapse' : 'Expand'}
            >
              {expanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Row 2: Subject */}
          <p className="text-body font-semibold text-slate-900 mt-2 line-clamp-2">
            {email.subject}
          </p>

          {/* Row 3: AI summary */}
          {email.ai_summary && (
            <p className="text-small text-slate-600 italic mt-1 line-clamp-2">
              {email.ai_summary}
            </p>
          )}

          {/* Row 4: Tags */}
          <div className="flex items-center gap-2 mt-3 flex-wrap">
            <span
              className={clsx(
                'inline-flex items-center rounded-full px-2 py-0.5 text-small font-medium',
                email.classification === 'Billable'
                  ? 'bg-green-100 text-green-700'
                  : email.classification === 'Flagged'
                  ? 'bg-orange-100 text-orange-700'
                  : 'bg-slate-100 text-slate-700'
              )}
            >
              {email.classification}
            </span>
            {email.category && (
              <span className="inline-flex items-center rounded-full bg-primary-50 text-primary px-2 py-0.5 text-small">
                {email.category}
              </span>
            )}
            {email.confidence && (
              <span
                className={clsx(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-small',
                  confidenceStyle
                )}
              >
                <span className={clsx('h-1.5 w-1.5 rounded-full', confidenceDot)} />
                {email.confidence} confidence
              </span>
            )}
            {email.attachments?.length > 0 && (
              <span className="inline-flex items-center gap-1 text-small text-slate-600">
                <Paperclip className="h-3 w-3" />
                {email.attachments.length} attachment
                {email.attachments.length !== 1 && 's'}
              </span>
            )}
          </div>

          {/* Row 5: Suggested billing */}
          {email.classification === 'Billable' && email.hours != null && (
            <p className="text-small text-slate-700 mt-2">
              → <span className="font-medium">{email.hours}</span> hrs @ $
              {email.rate?.toFixed(2)} =
              <span className="font-semibold ml-1">
                ${(email.hours * (email.rate || 0)).toFixed(2)}
              </span>
            </p>
          )}

          {/* Expanded view */}
          {expanded && (
            <div className="mt-4 pt-4 border-t border-slate-200 space-y-4">
              {/* Full body */}
              {email.body && (
                <div>
                  <p className="text-small font-medium text-slate-700 mb-1">
                    Email body
                  </p>
                  <div className="prose prose-sm max-w-none text-body text-slate-700 whitespace-pre-wrap bg-slate-50 p-3 rounded-md max-h-64 overflow-y-auto">
                    {email.body}
                  </div>
                </div>
              )}

              {/* Attachments */}
              {email.attachments?.length > 0 && (
                <div>
                  <p className="text-small font-medium text-slate-700 mb-2">
                    Attachments
                  </p>
                  <div className="space-y-2">
                    {email.attachments.map((att) => (
                      <AttachmentRow
                        key={att.id}
                        att={att}
                        onOpen={() => onOpenAttachment?.(att)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* AI reasoning */}
              {email.ai_reasoning && (
                <div className="rounded-md bg-primary-50 border border-primary-100 p-3">
                  <p className="text-small font-medium text-primary mb-1">
                    AI Reasoning
                  </p>
                  <p className="text-small text-slate-700">
                    {email.ai_reasoning}
                  </p>
                </div>
              )}

              {/* Manual override */}
              <div className="rounded-md border border-slate-200 p-3">
                <Toggle
                  checked={override}
                  onChange={setOverride}
                  label="Override AI classification"
                  description="Manually adjust category, hours or billable status"
                />

                {override && (
                  <div className="mt-3 space-y-3">
                    <Select
                      label="Category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      <option value="">Select category</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.description}>
                          {c.description}
                        </option>
                      ))}
                    </Select>
                    <Input
                      label="Override hours"
                      type="number"
                      step="0.1"
                      min="0"
                      value={hoursOverride}
                      onChange={(e) => setHoursOverride(e.target.value)}
                    />
                    <Toggle
                      checked={markedBillable}
                      onChange={setMarkedBillable}
                      label={markedBillable ? 'Billable' : 'Non-Billable'}
                    />
                    <Textarea
                      label="Notes / Comments"
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                    <div className="flex gap-2 justify-end">
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={RotateCcw}
                        onClick={handleResetToAI}
                      >
                        Reset to AI
                      </Button>
                      <Button size="sm" leftIcon={Save} onClick={handleSave}>
                        Save Changes
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {email.gmail_link && (
                <a
                  href={email.gmail_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-small text-primary hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  View original email in Gmail
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AttachmentRow({ att, onOpen }) {
  const icon = () => {
    const ext = (att.filename?.split('.').pop() || '').toLowerCase();
    if (['pdf'].includes(ext))
      return <FileText className="h-5 w-5 text-red-500" />;
    if (['xlsx', 'xls', 'csv'].includes(ext))
      return <FileSpreadsheet className="h-5 w-5 text-green-600" />;
    if (['docx', 'doc'].includes(ext))
      return <FileText className="h-5 w-5 text-blue-600" />;
    if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext))
      return <ImageIcon className="h-5 w-5 text-purple-500" />;
    return <File className="h-5 w-5 text-slate-500" />;
  };

  return (
    <div className="border border-slate-200 rounded-md p-3">
      <div className="flex items-center gap-3">
        {icon()}
        <div className="flex-1 min-w-0">
          <p className="text-body font-medium text-slate-900 truncate">
            {att.filename}
          </p>
          <p className="text-small text-slate-500">
            {formatFileSize(att.size)}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onOpen}
            className="text-small text-primary hover:underline px-2"
          >
            View
          </button>
          <a
            href={att.download_url}
            download
            className="text-small text-primary hover:underline px-2"
          >
            Download
          </a>
        </div>
      </div>
      {att.ai_summary && (
        <p className="text-small text-slate-600 italic mt-2 pl-8">
          {truncate(att.ai_summary, 200)}
        </p>
      )}
    </div>
  );
}
