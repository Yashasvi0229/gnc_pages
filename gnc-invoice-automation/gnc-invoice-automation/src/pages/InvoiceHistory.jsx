import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Plus,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Trash2,
  FileArchive,
  FileSpreadsheet,
  RotateCcw,
  Copy,
} from 'lucide-react';
import Button from '../components/common/Button';
import { Input } from '../components/common/Input';
import StatusPill from '../components/common/StatusPill';
import Pagination from '../components/common/Pagination';
import ConfirmModal from '../components/common/ConfirmModal';
import DateRangePicker from '../components/common/DateRangePicker';
import EmptyState from '../components/common/EmptyState';
import DropdownMenu from '../components/common/DropdownMenu';
import { TableSkeleton } from '../components/common/LoadingSkeleton';
import useDebounce from '../hooks/useDebounce';
import { invoiceApi, clientApi, rulesApi } from '../services/api';
import {
  formatCurrencyPrefixed,
  formatDate,
} from '../utils/formatters';

/**
 * Screen 7 — Invoice History (spec section 9)
 * Route: /invoices
 * Full listing with filter sidebar, search, and bulk actions.
 */
export default function InvoiceHistory() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Filter state — persisted to URL (spec 9.4: "Save filter state in URL query params")
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [statuses, setStatuses] = useState(
    (searchParams.get('statuses') || '').split(',').filter(Boolean)
  );
  const [clientIds, setClientIds] = useState(
    (searchParams.get('clients') || '').split(',').filter(Boolean)
  );
  const [categories, setCategories] = useState(
    (searchParams.get('categories') || '').split(',').filter(Boolean)
  );
  const [dateRange, setDateRange] = useState(null);
  const [amountMin, setAmountMin] = useState(
    searchParams.get('amount_min') || ''
  );
  const [amountMax, setAmountMax] = useState(
    searchParams.get('amount_max') || ''
  );
  const [createdBy, setCreatedBy] = useState(searchParams.get('created_by') || '');
  const [page, setPage] = useState(Number(searchParams.get('page') || 1));
  const [pageSize, setPageSize] = useState(
    Number(searchParams.get('limit') || 25)
  );
  const [sort, setSort] = useState({ key: 'created_at', dir: 'desc' });
  const [selected, setSelected] = useState(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const debouncedSearch = useDebounce(search, 300);

  // Sync filters to URL
  useEffect(() => {
    const p = new URLSearchParams();
    if (debouncedSearch) p.set('q', debouncedSearch);
    if (statuses.length) p.set('statuses', statuses.join(','));
    if (clientIds.length) p.set('clients', clientIds.join(','));
    if (categories.length) p.set('categories', categories.join(','));
    if (amountMin) p.set('amount_min', amountMin);
    if (amountMax) p.set('amount_max', amountMax);
    if (createdBy) p.set('created_by', createdBy);
    if (dateRange?.from) p.set('date_from', dateRange.from.toISOString());
    if (dateRange?.to) p.set('date_to', dateRange.to.toISOString());
    p.set('page', page);
    p.set('limit', pageSize);
    setSearchParams(p, { replace: true });
  }, [
    debouncedSearch,
    statuses,
    clientIds,
    categories,
    amountMin,
    amountMax,
    createdBy,
    dateRange,
    page,
    pageSize,
    setSearchParams,
  ]);

  const invoicesQ = useQuery({
    queryKey: [
      'invoices',
      debouncedSearch,
      statuses,
      clientIds,
      categories,
      dateRange,
      amountMin,
      amountMax,
      createdBy,
      page,
      pageSize,
      sort,
    ],
    queryFn: () =>
      invoiceApi
        .list({
          search: debouncedSearch || undefined,
          statuses: statuses.length ? statuses.join(',') : undefined,
          client_ids: clientIds.length ? clientIds.join(',') : undefined,
          categories: categories.length ? categories.join(',') : undefined,
          date_from: dateRange?.from?.toISOString(),
          date_to: dateRange?.to?.toISOString(),
          amount_min: amountMin || undefined,
          amount_max: amountMax || undefined,
          created_by: createdBy || undefined,
          page,
          limit: pageSize,
          sort_by: sort.key,
          sort_dir: sort.dir,
        })
        .then((r) => r.data),
  });

  const clientsQ = useQuery({
    queryKey: ['clients-all'],
    queryFn: () => clientApi.list().then((r) => r.data),
  });

  const rulesQ = useQuery({
    queryKey: ['rules'],
    queryFn: () => rulesApi.list().then((r) => r.data),
  });

  const invoices = invoicesQ.data?.items || [];
  const total = invoicesQ.data?.total || 0;

  const toggleSelected = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };
  const toggleSelectAll = () => {
    if (selected.size === invoices.length) setSelected(new Set());
    else setSelected(new Set(invoices.map((i) => i.id)));
  };

  const toggleSort = (key) => {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    );
  };

  const bulkDownload = async () => {
    try {
      const ids = Array.from(selected);
      const res = await invoiceApi.bulkDownload(ids);
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `invoices-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('ZIP download started');
      setSelected(new Set());
    } catch {
      toast.error('Failed to download');
    }
  };

  const exportCsv = async () => {
    try {
      const res = await invoiceApi.exportCsv({
        search: debouncedSearch || undefined,
        statuses: statuses.length ? statuses.join(',') : undefined,
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `invoices-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('CSV export started');
    } catch {
      toast.error('Failed to export');
    }
  };

  const bulkDeleteM = useMutation({
    mutationFn: async () => {
      const ids = Array.from(selected);
      await Promise.all(ids.map((id) => invoiceApi.delete(id)));
    },
    onSuccess: () => {
      toast.success(`Deleted ${selected.size} invoice(s)`);
      setSelected(new Set());
      invoicesQ.refetch();
    },
    onError: () => toast.error('Failed to delete some invoices'),
  });

  const singleDownload = async (id, invoiceNo) => {
    try {
      const res = await invoiceApi.download(id);
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoiceNo}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setStatuses([]);
    setClientIds([]);
    setCategories([]);
    setDateRange(null);
    setAmountMin('');
    setAmountMax('');
    setCreatedBy('');
    setPage(1);
  };

  const hasFilters =
    statuses.length ||
    clientIds.length ||
    categories.length ||
    dateRange ||
    amountMin ||
    amountMax ||
    createdBy ||
    debouncedSearch;

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6">
      {/* Header — spec 9.2 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-h1 text-slate-900">All Invoices</h1>
          <p className="text-body text-slate-500 mt-1">
            {total} total invoice{total !== 1 && 's'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            leftIcon={Download}
            onClick={exportCsv}
          >
            Export All
          </Button>
          <Button
            leftIcon={Plus}
            onClick={() => navigate('/invoices/new')}
          >
            New Invoice
          </Button>
        </div>
      </div>

      <div className="flex gap-6">
        {/* Filter Sidebar — spec 9.2 */}
        {sidebarOpen && (
          <aside className="w-72 shrink-0">
            <div className="bg-white rounded-lg border border-slate-200 shadow-card p-4 sticky top-20">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-h3 text-slate-900 flex items-center gap-2">
                  <Filter className="h-4 w-4" />
                  Filters
                </h2>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="text-slate-500 hover:text-slate-700"
                  aria-label="Collapse filters"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4">
                <Input
                  leftIcon={Search}
                  placeholder="Search by claim, invoice #, name"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />

                <CheckboxGroup
                  label="Status"
                  options={['Draft', 'Pending Review', 'Approved', 'Rejected']}
                  value={statuses}
                  onChange={(v) => {
                    setStatuses(v);
                    setPage(1);
                  }}
                />

                <MultiSelect
                  label="Client"
                  options={(clientsQ.data?.items || []).map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                  value={clientIds}
                  onChange={(v) => {
                    setClientIds(v);
                    setPage(1);
                  }}
                />

                <div>
                  <label className="block text-body font-medium text-slate-700 mb-1">
                    Date range
                  </label>
                  <DateRangePicker
                    value={dateRange}
                    onChange={(r) => {
                      setDateRange(r);
                      setPage(1);
                    }}
                  />
                </div>

                <div>
                  <label className="block text-body font-medium text-slate-700 mb-1">
                    Amount range
                  </label>
                  <div className="flex gap-2 items-center">
                    <Input
                      type="number"
                      placeholder="Min"
                      value={amountMin}
                      onChange={(e) => setAmountMin(e.target.value)}
                    />
                    <span className="text-slate-400">–</span>
                    <Input
                      type="number"
                      placeholder="Max"
                      value={amountMax}
                      onChange={(e) => setAmountMax(e.target.value)}
                    />
                  </div>
                </div>

                <MultiSelect
                  label="Category"
                  options={(rulesQ.data?.items || []).map((r) => ({
                    value: r.description,
                    label: r.description,
                  }))}
                  value={categories}
                  onChange={(v) => {
                    setCategories(v);
                    setPage(1);
                  }}
                />

                <Input
                  label="Created by"
                  placeholder="User name"
                  value={createdBy}
                  onChange={(e) => setCreatedBy(e.target.value)}
                />

                {hasFilters && (
                  <button
                    onClick={resetFilters}
                    className="text-small text-primary hover:underline flex items-center gap-1"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset filters
                  </button>
                )}
              </div>
            </div>
          </aside>
        )}

        <div className="flex-1 min-w-0">
          {!sidebarOpen && (
            <button
              onClick={() => setSidebarOpen(true)}
              className="mb-3 inline-flex items-center gap-1 text-small text-primary hover:underline"
            >
              <ChevronRight className="h-4 w-4" />
              Show filters
            </button>
          )}

          {/* Bulk actions bar */}
          {selected.size > 0 && (
            <div className="mb-3 bg-primary-50 border border-primary-100 rounded-md p-3 flex items-center justify-between">
              <span className="text-body text-primary font-medium">
                {selected.size} selected
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={FileArchive}
                  onClick={bulkDownload}
                >
                  Download as ZIP
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={FileSpreadsheet}
                  onClick={exportCsv}
                >
                  Export to CSV
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={Trash2}
                  onClick={() => setConfirmBulkDelete(true)}
                >
                  Delete Selected
                </Button>
              </div>
            </div>
          )}

          <div className="bg-white rounded-lg border border-slate-200 shadow-card overflow-hidden">
            {invoicesQ.isLoading ? (
              <TableSkeleton rows={10} cols={9} />
            ) : invoicesQ.isError ? (
              <div className="p-6 text-center">
                <p className="text-body text-slate-600 mb-3">
                  Failed to load invoices.
                </p>
                <Button
                  variant="secondary"
                  onClick={() => invoicesQ.refetch()}
                >
                  Retry
                </Button>
              </div>
            ) : invoices.length === 0 ? (
              <EmptyState
                title="No invoices found"
                message={
                  hasFilters
                    ? 'No invoices match your filters.'
                    : 'You have not created any invoices yet.'
                }
                action={
                  hasFilters ? (
                    <Button variant="secondary" onClick={resetFilters}>
                      Reset filters
                    </Button>
                  ) : (
                    <Button leftIcon={Plus} onClick={() => navigate('/invoices/new')}>
                      Create Invoice
                    </Button>
                  )
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="table-base">
                    <thead>
                      <tr>
                        <th className="w-8">
                          <input
                            type="checkbox"
                            checked={
                              selected.size === invoices.length &&
                              invoices.length > 0
                            }
                            onChange={toggleSelectAll}
                            className="rounded border-slate-300 text-primary focus:ring-primary"
                          />
                        </th>
                        <SortTh
                          column="invoice_no"
                          sort={sort}
                          onSort={toggleSort}
                        >
                          Invoice #
                        </SortTh>
                        <SortTh column="claim_no" sort={sort} onSort={toggleSort}>
                          Claim #
                        </SortTh>
                        <SortTh column="client_name" sort={sort} onSort={toggleSort}>
                          Client
                        </SortTh>
                        <SortTh
                          column="insured_name"
                          sort={sort}
                          onSort={toggleSort}
                        >
                          Insured
                        </SortTh>
                        <SortTh column="category" sort={sort} onSort={toggleSort}>
                          Category
                        </SortTh>
                        <SortTh
                          column="amount"
                          sort={sort}
                          onSort={toggleSort}
                          align="right"
                        >
                          Amount
                        </SortTh>
                        <SortTh column="status" sort={sort} onSort={toggleSort}>
                          Status
                        </SortTh>
                        <SortTh
                          column="created_at"
                          sort={sort}
                          onSort={toggleSort}
                        >
                          Created
                        </SortTh>
                        <SortTh column="approved_by" sort={sort} onSort={toggleSort}>
                          Approved By
                        </SortTh>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv) => (
                        <tr
                          key={inv.id}
                          onClick={() => navigate(`/invoices/${inv.id}/preview`)}
                          className="cursor-pointer"
                        >
                          <td onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selected.has(inv.id)}
                              onChange={() => toggleSelected(inv.id)}
                              className="rounded border-slate-300 text-primary focus:ring-primary"
                            />
                          </td>
                          <td>
                            <span className="text-primary font-medium">
                              {inv.invoice_no}
                            </span>
                          </td>
                          <td>{inv.claim_no}</td>
                          <td>{inv.client_name}</td>
                          <td>{inv.insured_name}</td>
                          <td className="text-slate-600">
                            {inv.primary_category || '—'}
                          </td>
                          <td className="text-right font-semibold text-slate-900">
                            {formatCurrencyPrefixed(inv.amount, inv.currency)}
                          </td>
                          <td>
                            <StatusPill status={inv.status} />
                          </td>
                          <td className="text-slate-600">
                            {formatDate(inv.created_at)}
                          </td>
                          <td className="text-slate-600">
                            {inv.approved_by || '—'}
                          </td>
                          <td
                            className="text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-1 justify-end">
                              <button
                                onClick={() =>
                                  navigate(`/invoices/${inv.id}/preview`)
                                }
                                className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                                title="View"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() =>
                                  singleDownload(inv.id, inv.invoice_no)
                                }
                                className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                                title="Download"
                              >
                                <Download className="h-4 w-4" />
                              </button>
                              <DropdownMenu
                                items={[
                                  {
                                    label: 'View',
                                    icon: Eye,
                                    onClick: () =>
                                      navigate(`/invoices/${inv.id}/preview`),
                                  },
                                  {
                                    label: 'Download',
                                    icon: Download,
                                    onClick: () =>
                                      singleDownload(inv.id, inv.invoice_no),
                                  },
                                  {
                                    label: 'Duplicate',
                                    icon: Copy,
                                    onClick: async () => {
                                      try {
                                        const res = await invoiceApi.duplicate(
                                          inv.id
                                        );
                                        navigate(
                                          `/invoices/review/${res.data.draft_id}`
                                        );
                                      } catch {
                                        toast.error('Failed to duplicate');
                                      }
                                    },
                                  },
                                  {
                                    label: 'Delete',
                                    icon: Trash2,
                                    danger: true,
                                    onClick: async () => {
                                      if (confirm('Delete this invoice?')) {
                                        await invoiceApi.delete(inv.id);
                                        toast.success('Invoice deleted');
                                        invoicesQ.refetch();
                                      }
                                    },
                                  },
                                ]}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  page={page}
                  pageSize={pageSize}
                  total={total}
                  onPageChange={setPage}
                  onPageSizeChange={(sz) => {
                    setPageSize(sz);
                    setPage(1);
                  }}
                />
              </>
            )}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmBulkDelete}
        onClose={() => setConfirmBulkDelete(false)}
        onConfirm={() => {
          setConfirmBulkDelete(false);
          bulkDeleteM.mutate();
        }}
        title={`Delete ${selected.size} invoice(s)?`}
        message="This action cannot be undone."
        confirmText="Delete"
        loading={bulkDeleteM.isPending}
      />
    </div>
  );
}

function SortTh({ column, sort, onSort, align = 'left', children }) {
  const active = sort.key === column;
  return (
    <th className={align === 'right' ? 'text-right' : 'text-left'}>
      <button
        onClick={() => onSort(column)}
        className="inline-flex items-center gap-1 hover:text-slate-900"
      >
        {children}
        {active && (
          <span className="text-primary">{sort.dir === 'asc' ? '▲' : '▼'}</span>
        )}
      </button>
    </th>
  );
}

function CheckboxGroup({ label, options, value, onChange }) {
  return (
    <div>
      <label className="block text-body font-medium text-slate-700 mb-1">
        {label}
      </label>
      <div className="space-y-1">
        {options.map((opt) => (
          <label
            key={opt}
            className="flex items-center gap-2 text-body text-slate-700"
          >
            <input
              type="checkbox"
              checked={value.includes(opt)}
              onChange={() =>
                onChange(
                  value.includes(opt)
                    ? value.filter((v) => v !== opt)
                    : [...value, opt]
                )
              }
              className="rounded border-slate-300 text-primary focus:ring-primary"
            />
            {opt}
          </label>
        ))}
      </div>
    </div>
  );
}

function MultiSelect({ label, options, value, onChange }) {
  return (
    <div>
      <label className="block text-body font-medium text-slate-700 mb-1">
        {label}
      </label>
      <div className="max-h-40 overflow-y-auto border border-slate-200 rounded p-2 space-y-1">
        {options.length === 0 && (
          <p className="text-small text-slate-400">No options</p>
        )}
        {options.map((opt) => (
          <label
            key={opt.value}
            className="flex items-center gap-2 text-body text-slate-700"
          >
            <input
              type="checkbox"
              checked={value.includes(opt.value)}
              onChange={() =>
                onChange(
                  value.includes(opt.value)
                    ? value.filter((v) => v !== opt.value)
                    : [...value, opt.value]
                )
              }
              className="rounded border-slate-300 text-primary focus:ring-primary"
            />
            <span className="truncate">{opt.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
