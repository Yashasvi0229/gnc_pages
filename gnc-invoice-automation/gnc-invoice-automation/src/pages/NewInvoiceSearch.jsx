import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Search,
  ChevronDown,
  ChevronUp,
  Info,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import Button from '../components/common/Button';
import { Input, Select } from '../components/common/Input';
import Breadcrumb from '../components/common/Breadcrumb';
import DateRangePicker from '../components/common/DateRangePicker';
import { clientApi, invoiceApi } from '../services/api';
import { claimSchema } from '../utils/validators';

const RECENT_KEY = 'gnc_recent_searches';

/**
 * Screen 3 — New Invoice (Search) (spec section 5)
 * Route: /invoices/new
 */
export default function NewInvoiceSearch() {
  const navigate = useNavigate();

  const [searchType, setSearchType] = useState('Both'); // spec 5.2 toggle group
  const [query, setQuery] = useState('');
  const [error, setError] = useState(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [dateRange, setDateRange] = useState(null);
  const [clientId, setClientId] = useState('');
  const [excludeKeywords, setExcludeKeywords] = useState('');
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState([]);

  // Load recent searches from localStorage (spec 5.5)
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      setRecent(stored);
    } catch {
      setRecent([]);
    }
  }, []);

  const clientsQ = useQuery({
    queryKey: ['clients-active'],
    queryFn: () => clientApi.list({ status: 'active' }).then((r) => r.data),
  });

  const persistRecent = (item) => {
    const next = [item, ...recent.filter((r) => r.query !== item.query)].slice(
      0,
      10 // spec 5.5: up to 10
    );
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    setRecent(next);
  };

  const runSearch = async (overrides = {}) => {
    const effectiveQuery = overrides.query ?? query;
    const parsed = claimSchema.safeParse(effectiveQuery);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const payload = {
        search_type: overrides.searchType ?? searchType,
        query: effectiveQuery,
        date_from: dateRange?.from?.toISOString(),
        date_to: dateRange?.to?.toISOString(),
        client_id: clientId || undefined,
        exclude_keywords: excludeKeywords
          ? excludeKeywords.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
      };
      // spec 5.5: POST /api/invoices/search returns { jobId, estimatedTime }
      const res = await invoiceApi.search(payload);
      const { jobId } = res.data;
      persistRecent({
        query: effectiveQuery,
        searchType: overrides.searchType ?? searchType,
        timestamp: new Date().toISOString(),
      });
      // spec 5.3: navigate to processing screen
      navigate(`/invoices/new/processing/${jobId}`);
    } catch (err) {
      const msg =
        err?.response?.data?.detail ||
        'Search failed. Please check the claim number and try again.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    // spec 5.5: Enter to submit
    if (e.key === 'Enter') runSearch();
  };

  const reRunRecent = (item) => {
    setQuery(item.query);
    setSearchType(item.searchType || 'Both');
    runSearch({ query: item.query, searchType: item.searchType });
  };

  return (
    <div className="max-w-3xl mx-auto px-6 py-6">
      <Breadcrumb
        items={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Create New Invoice' },
        ]}
      />

      <div className="mb-6">
        <h1 className="text-h1 text-slate-900">Create New Invoice</h1>
        <p className="text-body text-slate-500 mt-1">
          Enter a claim number or file name to fetch related emails and generate
          an invoice draft
        </p>
      </div>

      {/* Main search card */}
      <div className="bg-white rounded-lg shadow-card border border-slate-200 p-6">
        {/* Toggle button group — spec 5.2 */}
        <div className="mb-4">
          <label className="block text-body font-medium text-slate-700 mb-2">
            Search by
          </label>
          <div className="inline-flex rounded-md border border-slate-300 p-1 bg-slate-50">
            {['Claim Number', 'File Name', 'Both'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setSearchType(opt)}
                className={`px-4 py-1.5 text-body rounded font-medium transition-colors ${
                  searchType === opt
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        {/* Large search input */}
        <Input
          label="Claim Number or File Name"
          required
          placeholder="e.g., CLM-2026-4471 or Abed Samman"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={handleKeyDown}
          error={error}
          leftIcon={Search}
          className="text-body py-2.5"
        />

        {/* Advanced options — spec 5.2 collapsible */}
        <div className="mt-5">
          <button
            type="button"
            onClick={() => setAdvancedOpen(!advancedOpen)}
            className="inline-flex items-center gap-1 text-body text-primary hover:underline"
          >
            {advancedOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
            Advanced Options (Optional)
          </button>

          {advancedOpen && (
            <div className="mt-3 border border-slate-200 rounded-md p-4 space-y-4 bg-slate-50">
              <div>
                <label className="block text-body font-medium text-slate-700 mb-1">
                  Only fetch emails between
                </label>
                <DateRangePicker value={dateRange} onChange={setDateRange} />
              </div>
              <Select
                label="Client (auto-detect if not selected)"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
              >
                <option value="">Auto-detect</option>
                {(clientsQ.data?.items || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Input
                label="Exclude emails containing these words"
                placeholder="Comma-separated, e.g., internal, draft, budget"
                value={excludeKeywords}
                onChange={(e) => setExcludeKeywords(e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Info panel — spec 5.2 */}
        <div className="mt-5 rounded-md bg-primary-50 border border-primary-100 p-4 flex gap-3">
          <Info className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <div className="text-body text-slate-700">
            <p className="font-medium mb-1">What happens next:</p>
            <p>
              The system will search your Gmail for related emails, analyze all
              attachments (PDF, DOCX, XLSX, images), classify each email as
              billable or non-billable, and generate a draft invoice for your
              review.{' '}
              <span className="italic">This typically takes 1–3 minutes.</span>
            </p>
          </div>
        </div>

        {/* Action buttons — spec 5.2 */}
        <div className="mt-6 flex items-center justify-end gap-3">
          <Button
            variant="secondary"
            onClick={() => navigate('/dashboard')}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            leftIcon={Sparkles}
            onClick={() => runSearch()}
            loading={loading}
            size="lg"
          >
            {loading ? 'Initiating search…' : 'Fetch Emails & Analyze'}
          </Button>
        </div>
      </div>

      {/* Recent Searches — spec 5.2 */}
      {recent.length > 0 && (
        <div className="mt-8">
          <h2 className="text-h3 text-slate-800 mb-3">Recent Searches</h2>
          <div className="flex flex-wrap gap-2">
            {recent.slice(0, 5).map((r, i) => (
              <button
                key={i}
                onClick={() => reRunRecent(r)}
                className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-body text-slate-700 hover:border-primary hover:text-primary transition-colors"
              >
                <span className="font-medium">{r.query}</span>
                <span className="text-small text-slate-400">
                  {new Date(r.timestamp).toLocaleDateString()}
                </span>
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
