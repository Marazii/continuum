app/pages/enterprise/employee-list.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { fetchEmployees } from '../../lib/api/enterprise';
import { EmployeeTable } from '../../components/enterprise/EmployeeTable';
import type { Employee, EmployeeListResponse } from '../../types/enterprise';

const PAGE_SIZE = 20;

export default function EmployeeListPage() {
  const router = useRouter();

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEmployees = useCallback(
    async (currentPage: number, currentSearch: string) => {
      setLoading(true);
      setError(null);
      try {
        const data: EmployeeListResponse = await fetchEmployees({
          page: currentPage,
          pageSize: PAGE_SIZE,
          search: currentSearch || undefined,
        });
        setEmployees(data.employees);
        setTotal(data.total);
      } catch (err: any) {
        setError(err?.message ?? 'Failed to load employees.');
        setEmployees([]);
        setTotal(0);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Reload whenever page or search changes
  useEffect(() => {
    loadEmployees(page, search);
  }, [page, search, loadEmployees]);

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  const handleSearch = (query: string) => {
    // Reset to first page whenever the search query changes
    setPage(1);
    setSearch(query);
  };

  const handleEmployeeClick = (employeeId: string) => {
    router.push(`/enterprise/employee-detail?id=${employeeId}`);
  };

  return (
    <>
      <Head>
        <title>Employees — EnterpriseShield</title>
      </Head>

      <div className="min-h-screen bg-gray-50">
        {/* Top navigation bar */}
        <header className="bg-white border-b border-gray-200 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              <div className="flex items-center gap-3">
                {/* Logo / brand */}
                <div className="flex-shrink-0">
                  <span className="text-xl font-bold text-indigo-700 tracking-tight">
                    EnterpriseShield
                  </span>
                </div>

                {/* Breadcrumb */}
                <nav className="hidden sm:flex items-center gap-1 text-sm text-gray-500">
                  <span>/</span>
                  <span className="font-medium text-gray-800">Employees</span>
                </nav>
              </div>

              {/* Right-side nav links */}
              <nav className="flex items-center gap-4 text-sm font-medium text-gray-600">
                <button
                  onClick={() => router.push('/enterprise/anomaly-alerts')}
                  className="hover:text-indigo-700 transition-colors"
                >
                  Anomaly Alerts
                </button>
                <button
                  onClick={() => router.push('/enterprise/backup-settings')}
                  className="hover:text-indigo-700 transition-colors"
                >
                  Backup Settings
                </button>
              </nav>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Page heading */}
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-gray-900">Employee Directory</h1>
            <p className="mt-1 text-sm text-gray-500">
              Manage employee context inventories and enrollment status across your organisation.
            </p>
          </div>

          {/* Stats bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <StatCard
              label="Total Employees"
              value={total}
              loading={loading}
              color="indigo"
            />
            <StatCard
              label="Enrolled"
              value={employees.filter((e) => e.profileStatus === 'enrolled').length}
              loading={loading}
              color="green"
              note="on current page"
            />
            <StatCard
              label="Pending / Not Enrolled"
              value={
                employees.filter(
                  (e) => e.profileStatus === 'pending' || e.profileStatus === 'not_enrolled'
                ).length
              }
              loading={loading}
              color="yellow"
              note="on current page"
            />
          </div>

          {/* Error banner */}
          {error && !loading && (
            <div className="mb-4 rounded-md bg-red-50 border border-red-200 p-4 flex items-start gap-3">
              <ErrorIcon />
              <div>
                <p className="text-sm font-semibold text-red-800">Error loading employees</p>
                <p className="text-sm text-red-700 mt-0.5">{error}</p>
                <button
                  onClick={() => loadEmployees(page, search)}
                  className="mt-2 text-sm font-medium text-red-700 underline hover:text-red-900"
                >
                  Retry
                </button>
              </div>
            </div>
          )}

          {/* Employee table */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <EmployeeTable
              employees={employees}
              total={total}
              page={page}
              pageSize={PAGE_SIZE}
              loading={loading}
              onPageChange={handlePageChange}
              onSearch={handleSearch}
              onEmployeeClick={handleEmployeeClick}
            />
          </div>
        </main>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

interface StatCardProps {
  label: string;
  value: number;
  loading: boolean;
  color: 'indigo' | 'green' | 'yellow' | 'red';
  note?: string;
}

function StatCard({ label, value, loading, color, note }: StatCardProps) {
  const colorMap: Record<string, string> = {
    indigo: 'text-indigo-700 bg-indigo-50 border-indigo-100',
    green: 'text-green-700 bg-green-50 border-green-100',
    yellow: 'text-yellow-700 bg-yellow-50 border-yellow-100',
    red: 'text-red-700 bg-red-50 border-red-100',
  };

  return (
    <div className={`rounded-lg border p-4 ${colorMap[color]}`}>
      <p className="text-xs font-semibold uppercase tracking-wide opacity-70">{label}</p>
      {loading ? (
        <div className="mt-1 h-8 w-16 bg-current opacity-10 rounded animate-pulse" />
      ) : (
        <p className="mt-1 text-3xl font-bold">{value.toLocaleString()}</p>
      )}
      {note && <p className="mt-0.5 text-xs opacity-60">{note}</p>}
    </div>
  );
}

function ErrorIcon() {
  return (
    <svg
      className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 100-16 8 8 0 000 16zm-.75-4.75a.75.75 0 001.5 0V9.5a.75.75 0 00-1.5 0v3.75zm.75-7a.75.75 0 100 1.5.75.75 0 000-1.5z"
        clipRule="evenodd"
      />
    </svg>
  );
}