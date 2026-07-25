import React, { useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Plus,
  FileText,
  Clock,
  CheckCircle,
  AlertTriangle,
  Search,
  Eye,
  Download,
  Copy,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import Button from '../components/common/Button';
import { Input, Select } from '../components/common/Input';
import StatusPill from '../components/common/StatusPill';
import EmptyState from '../components/common/EmptyState';
import DropdownMenu from '../components/common/DropdownMenu';
import DateRangePicker from '../components/common/DateRangePicker';
import ConfirmModal from '../components/common/ConfirmModal';
import Pagination from '../components/common/Pagination';
import { TableSkeleton, StatCardSkeleton } from '../components/common/LoadingSkeleton';
import useAuth from '../hooks/useAuth';
import useDebounce from '../hooks/useDebounce';
import { dashboardApi, invoiceApi, clientApi } from '../services/api';
import {
  formatCurrencyPrefixed,
  formatDate,
  formatFullDate,
} from '../utils/formatters';

/**
 * Screen 2 — Dashboard (spec section 4)
 * Route: /dashboard
 * Landing page with statistics, recent invoices, filters and quick actions.
 */
export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  // Filter state (spec 4.2 Filter Bar)
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [clientId, setClientId] = useState('');
  const [dateRange, setDateRange] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10); // spec 4.5: 10 rows per page
  const [sort, setSort] = useState({ key: 'created_at', dir: 'desc' });
  const debouncedSearch = useDebounce(search, 300); // spec 4.5

  const [deleteTarget, setDeleteTarget] = useState(null);

  // Stats (spec 4.5: GET /api/dashboard/stats)
  const statsQ = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () => dashboardApi.getStats().then((r) => r.data),
  });

  // Recent invoices (spec 4.5: GET /api/invoices?status=&client=&date_range=&search=&page=&limit=)
  const invoicesQ = useQuery({
    queryKey: [
      'dashboard-invoices',
      debouncedSearch,
      status,
      clientId,
      dateRange,
      page,
      pageSize,
      sort,
    ],
    queryFn: () =>
      invoiceApi
        .list({
          search: debouncedSearch || undefined,
          status: status || undefined,
          client_id: clientId || undefined,
          date_from: dateRange?.from?.toISOString(),
          date_to: dateRange?.to?.toISOString(),
          page,
          limit: pageSize,
          sort_by: sort.key,
          sort_dir: sort.dir,
        })
        .then((r) => r.data),
  });

  // Clients for filter dropdown
  const clientsQ = useQuery({
    queryKey: ['clients-active'],
    queryFn: () =>
      clientApi.list({ status: 'active' }).then((r) => r.data),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => invoiceApi.delete(id),
    onSuccess: () => {
      toast.success('Invoice deleted');
      qc.invalidateQueries({ queryKey: ['dashboard-invoices'] });
      qc.invalidateQueries({ queryKey: ['dashboard-stats'] });
    },
    onError: () => toast.error('Failed to delete invoice'),
  });

  const downloadInvoice = async (id, invoiceNo) => {
    try {
      const res = await invoiceApi.download(id);
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoiceNo}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Download started');
    } catch {
      toast.error('Failed to download invoice');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setStatus('');
    setClientId('');
    setDateRange(null);
    setPage(1);
  };

  const toggleSort = (key) => {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    );
  };

  const invoices = invoicesQ.data?.items || [];
  const total = invoicesQ.data?.total || 0;
  const hasFilters = Boolean(search || status || clientId || dateRange);
  const isEmpty = !invoicesQ.isLoading && invoices.length === 0 && !hasFilters;
  const isFilteredEmpty =
    !invoicesQ.isLoading && invoices.length === 0 && hasFilters;

  // Stats display (spec 4.2 4 stat cards)
  const stats = statsQ.data;

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6">
      {/* Header section — spec 4.2 */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-h1 text-slate-900">
            Welcome back, {user?.name?.split(' ')[0] || 'there'}
          </h1>
          <p className="text-body text-slate-500 mt-1">
            Today is {formatFullDate()}
          </p>
        </div>
        <Button
          leftIcon={Plus}
          size="lg"
          onClick={() => navigate('/invoices/new')}
        >
          Create New Invoice
        </Button>
      </div>

      {/* Statistics cards — spec 4.2 (4 cards in a row) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {statsQ.isLoading ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              icon={FileText}
              iconColor="text-primary bg-primary-50"
              label="Total This Month"
              value={`${stats?.total_this_month?.count ?? 0} invoices`}
              subText={`${formatCurrencyPrefixed(
                stats?.total_this_month?.amount ?? 0
              )} total`}
            />
            <StatCard
              icon={Clock}
              iconColor="text-yellow-600 bg-yellow-50"
              label="Pending Review"
              value={`${stats?.pending_review ?? 0} drafts`}
              subText="Requires your attention"
              onClick={() => {
                setStatus('Pending Review');
                setPage(1);
              }}
            />
            <StatCard
              icon={CheckCircle}
              iconColor="text-success bg-green-50"
              label="Approved"
              value={`${stats?.approved ?? 0} invoices`}
              subText="Ready to send"
              onClick={() => {
                setStatus('Approved');
                setPage(1);
              }}
            />
            <StatCard
              icon={AlertTriangle}
              iconColor="text-flagged bg-orange-50"
              label="Flagged"
              value={`${stats?.flagged ?? 0} items`}
              subText="Needs manual review"
              onClick={() => {
                setStatus('Flagged');
                setPage(1);
              }}
            />
          </>
        )}
      </div>

      {/* Filter Bar — spec 4.2 */}
      <div className="bg-white rounded-lg shadow-card border border-slate-200 mb-6">
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 items-end">
          <div className="xl:col-span-2">
            <Input
              placeholder="Search by claim #, invoice #, or insured name"
              leftIcon={Search}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="Draft">Draft</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </Select>
          <Select
            value={clientId}
            onChange={(e) => {
              setClientId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Clients</option>
            {(clientsQ.data?.items || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <DateRangePicker
            value={dateRange}
            onChange={(range) => {
              setDateRange(range);
              setPage(1);
            }}
          />
        </div>
        {hasFilters && (
          <div className="border-t border-slate-100 px-4 py-2 flex justify-end">
            <button
              onClick={resetFilters}
              className="text-small text-primary hover:underline flex items-center gap-1"
            >
              <RotateCcw className="h-3 w-3" />
              Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Recent invoices table — spec 4.2 */}
      <div className="bg-white rounded-lg shadow-card border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-h3 text-slate-900">Recent Invoices</h2>
          <Link
            to="/invoices"
            className="text-small text-primary hover:underline"
          >
            View all →
          </Link>
        </div>

        {invoicesQ.isLoading ? (
          <TableSkeleton rows={5} cols={8} />
        ) : invoicesQ.isError ? (
          <div className="p-6 text-center">
            <p className="text-body text-slate-600 mb-3">
              Failed to load invoices.
            </p>
            <Button variant="secondary" onClick={() => invoicesQ.refetch()}>
              Retry
            </Button>
          </div>
        ) : isEmpty ? (
          <EmptyState
            icon={FileText}
            title="No invoices yet"
            message="Create your first invoice to get started!"
            action={
              <Button leftIcon={Plus} onClick={() => navigate('/invoices/new')}>
                Create New Invoice
              </Button>
            }
          />
        ) : isFilteredEmpty ? (
          <EmptyState
            icon={Search}
            title="No matches"
            message="No invoices match your filters. Try adjusting them."
            action={
              <Button variant="secondary" onClick={resetFilters}>
                Reset filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <SortableTh
                      column="invoice_no"
                      sort={sort}
                      onSort={toggleSort}
                    >
                      Invoice #
                    </SortableTh>
                    <SortableTh column="claim_no" sort={sort} onSort={toggleSort}>
                      Claim #
                    </SortableTh>
                    <SortableTh column="client" sort={sort} onSort={toggleSort}>
                      Client
                    </SortableTh>
                    <SortableTh column="insured" sort={sort} onSort={toggleSort}>
                      Insured
                    </SortableTh>
                    <SortableTh
                      column="amount"
                      sort={sort}
                      onSort={toggleSort}
                      align="right"
                    >
                      Amount
                    </SortableTh>
                    <SortableTh column="status" sort={sort} onSort={toggleSort}>
                      Status
                    </SortableTh>
                    <SortableTh
                      column="created_at"
                      sort={sort}
                      onSort={toggleSort}
                    >
                      Date Created
                    </SortableTh>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td>
                        <Link
                          to={`/invoices/${inv.id}/preview`}
                          className="text-primary hover:underline font-medium"
                        >
                          {inv.invoice_no}
                        </Link>
                      </td>
                      <td className="text-slate-700">{inv.claim_no}</td>
                      <td className="text-slate-700">
                        <div className="flex items-center gap-2">
                          {inv.client_logo_url && (
                            <img
                              src={inv.client_logo_url}
                              alt=""
                              className="h-5 w-5 rounded object-contain"
                            />
                          )}
                          {inv.client_name}
                        </div>
                      </td>
                      <td className="text-slate-700">{inv.insured_name}</td>
                      <td className="text-right font-semibold text-slate-900">
                        {formatCurrencyPrefixed(inv.amount, inv.currency)}
                      </td>
                      <td>
                        <StatusPill status={inv.status} />
                      </td>
                      <td className="text-slate-600">
                        {formatDate(inv.created_at)}
                      </td>
                      <td className="text-right">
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
                              downloadInvoice(inv.id, inv.invoice_no)
                            }
                            className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                            title="Download"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <DropdownMenu
                            items={[
                              {
                                label: 'View Details',
                                icon: Eye,
                                onClick: () =>
                                  navigate(`/invoices/${inv.id}/preview`),
                              },
                              {
                                label: 'Download Excel',
                                icon: Download,
                                onClick: () =>
                                  downloadInvoice(inv.id, inv.invoice_no),
                              },
                              {
                                label: 'Duplicate',
                                icon: Copy,
                                onClick: async () => {
                                  try {
                                    const res = await invoiceApi.duplicate(
                                      inv.id
                                    );
                                    toast.success('Draft created');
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
                                onClick: () => setDeleteTarget(inv),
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
              showPageSize={false}
            />
          </>
        )}
      </div>

      {/* Delete confirmation modal */}
      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          deleteMutation.mutate(deleteTarget.id);
          setDeleteTarget(null);
        }}
        title="Delete invoice?"
        message={`This will permanently delete invoice ${deleteTarget?.invoice_no}. This action cannot be undone.`}
        confirmText="Delete"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}

function StatCard({ icon: Icon, iconColor, label, value, subText, onClick }) {
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className={`bg-white rounded-lg shadow-card border border-slate-200 p-5 text-left w-full ${
        onClick ? 'hover:shadow-card-hover transition-shadow cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-small text-slate-500 mb-1">{label}</p>
          <p className="text-h2 font-semibold text-slate-900">{value}</p>
          <p className="text-small text-slate-500 mt-1">{subText}</p>
        </div>
        <div className={`p-2 rounded-lg ${iconColor}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </button>
  );
}

function SortableTh({ column, sort, onSort, align = 'left', children }) {
  const isActive = sort.key === column;
  return (
    <th className={align === 'right' ? 'text-right' : 'text-left'}>
      <button
        onClick={() => onSort(column)}
        className="inline-flex items-center gap-1 hover:text-slate-900"
      >
        {children}
        {isActive && (
          <span className="text-primary">{sort.dir === 'asc' ? '▲' : '▼'}</span>
        )}
      </button>
    </th>
  );
}
