'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Employee } from '../../types/enterprise';
import EmployeeStatusBadge from './EmployeeStatusBadge';

interface EmployeeTableProps {
  employees: Employee[];
  total: number;
  page: number;
  pageSize: number;
  loading: boolean;
  onPageChange: (page: number) => void;
  onSearch: (query: string) => void;
  onEmployeeClick: (employeeId: string) => void;
}

const SkeletonRow: React.FC = () => (
  <tr className="animate-pulse">
    <td className="px-6 py-4">
      <div className="flex flex-col gap-1">
        <div className="h-4 bg-gray-200 rounded w-32" />
        <div className="h-3 bg-gray-100 rounded w-24" />
      </div>
    </td>
    <td className="px-6 py-4">
      <div className="h-4 bg-gray-200 rounded w-40" />
    </td>
    <td className="px-6 py-4">
      <div className="h-4 bg-gray-200 rounded w-24" />
    </td>
    <td className="px-6 py-4">
      <div className="h-6 bg-gray-200 rounded-full w-20" />
    </td>
    <td className="px-6 py-4">
      <div className="h-4 bg-gray-200 rounded w-28" />
    </td>
    <td className="px-6 py-4">
      <div className="h-4 bg-gray-200 rounded w-8" />
    </td>
    <td className="px-6 py-4">
      <div className="h-8 bg-gray-200 rounded w-24" />
    </td>
  </tr>
);

const EmptyState: React.FC<{ searchQuery: string }> = ({ searchQuery }) => (
  <tr>
    <td colSpan={7} className="px-6 py-16 text-center">
      <div className="flex flex-col items-center gap-3">
        <svg
          className="w-12 h-12 text-gray-300"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z"
          />
        </svg>
        <p className="text-gray-500 font-medium text-base">
          {searchQuery
            ? `No employees found matching "${searchQuery}"`
            : 'No employees found'}
        </p>
        {searchQuery && (
          <p className="text-gray-400 text-sm">
            Try adjusting your search terms or clearing the filter.
          </p>
        )}
      </div>
    </td>
  </tr>
);

function formatLastActivity(dateStr: string | null): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '—';
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const COLUMNS = [
  { label: 'Employee', key: 'name' },
  { label: 'Email', key: 'email' },
  { label: 'Department', key: 'department' },
  { label: 'Status', key: 'profileStatus' },
  { label: 'Last Activity', key: 'lastActivityAt' },
  { label: 'Models', key: 'connectedModels' },
  { label: 'Actions', key: 'actions' },
];

const EmployeeTable: React.FC<EmployeeTableProps> = ({
  employees,
  total,
  page,
  pageSize,
  loading,
  onPageChange,
  onSearch,
  onEmployeeClick,
}) => {
  const [searchValue, setSearchValue] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const startItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, total);

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setSearchValue(value);
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      debounceRef.current = setTimeout(() => {
        onSearch(value);
      }, 300);
    },
    [onSearch]
  );

  const handleClearSearch = useCallback(() => {
    setSearchValue('');
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    onSearch('');
  }, [onSearch]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const handlePrevPage = () => {
    if (page > 1) onPageChange(page - 1);
  };

  const handleNextPage = () => {
    if (page < totalPages) onPageChange(page + 1);
  };

  const getPageNumbers = (): (number | 'ellipsis-start' | 'ellipsis-end')[] => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | 'ellipsis-start' | 'ellipsis-end')[] = [];
    pages.push(1);
    if (page > 3) pages.push('ellipsis-start');
    const rangeStart = Math.max(2, page - 1);
    const rangeEnd = Math.min(totalPages - 1, page + 1);
    for (let i = rangeStart; i <= rangeEnd; i++) {
      pages.push(i);
    }
    if (page < totalPages - 2) pages.push('ellipsis-end');
    pages.push(totalPages);
    return pages;
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Search bar */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
            <svg
              className="w-4 h-4 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
              />
            </svg>
          </span>
          <input
            type="text"
            value={searchValue}
            onChange={handleSearchChange}
            placeholder="Search employees by name, email, or department..."
            className="w-full pl-9 pr-9 py-2.5 text-sm border border-gray-300 rounded-lg bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors"
          />
          {searchValue && (
            <button
              onClick={handleClearSearch}
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 hover:text-gray-600 transition-colors"
              aria-label="Clear search"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
        <div className="text-sm text-gray-500 whitespace-nowrap">
          {loading ? (
            <span className="inline-flex items-center gap-1.5">
              <svg className="w-4 h-4 animate-spin text-indigo-500" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Loading...
            </span>
          ) : total > 0 ? (
            <>
              Showing <span className="font-medium text-gray-700">{startItem}–{endItem}</span> of{' '}
              <span className="font-medium text-gray-700">{total}</span> employees
            </>
          ) : null}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-gray-200">
          <thead>
            <tr className="bg-gray-50">
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap"
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {loading ? (
              <>
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
              </>
            ) : employees.length === 0 ? (
              <EmptyState searchQuery={searchValue} />
            ) : (
              employees.map((employee) => (
                <EmployeeRow
                  key={employee.id}
                  employee={employee}
                  onEmployeeClick={onEmployeeClick}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {!loading && total > 0 && (
        <div className="flex items-center justify-between px-1">
          <div className="text-sm text-gray-500">
            Page <span className="font-medium text-gray-700">{page}</span> of{' '}
            <span className="font-medium text-gray-700">{totalPages}</span>
          </div>
          <nav className="flex items-center gap-1" aria-label="Pagination">
            {/* Previous */}
            <button
              onClick={handlePrevPage}
              disabled={page <= 1}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 hover:border-gray-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm"
              aria-label="Previous page"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
              </svg>
            </button>

            {/* Page numbers */}
            {getPageNumbers().map((p, index) =>
              p === 'ellipsis-start' || p === 'ellipsis-end' ? (
                <span
                  key={`${p}-${index}`}
                  className="inline-flex items-center justify-center w-9 h-9 text-gray-400 text-sm select-none"
                >
                  …
                </span>
              ) : (
                <button
                  key={p}
                  onClick={() => onPageChange(p as number)}
                  aria-current={p === page ? 'page' : undefined}
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border text-sm font-medium transition-colors
                    ${
                      p === page
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                        : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400'
                    }`}
                >
                  {p}
                </button>
              )
            )}

            {/* Next */}
            <button
              onClick={handleNextPage}
              disabled={page >= totalPages}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 hover:border-gray-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm"
              aria-label="Next page"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
              </svg>
            </button>
          </nav>
        </div>
      )}
    </div>
  );
};

interface EmployeeRowProps {
  employee: Employee;
  onEmployeeClick: (employeeId: string) => void;
}

const EmployeeRow: React.FC<EmployeeRowProps> = ({ employee, onEmployeeClick }) => {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <tr
      className={`transition-colors ${isHovered ? 'bg-indigo-50/40' : 'bg-white'}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Name + initials avatar */}
      <td className="px-6 py-4 whitespace-nowrap">
        <div className="flex items-center gap-3">
          <div className="flex-shrink-0">
            <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-sm font-semibold select-none">
              {getInitials(employee.name)}
            </div>
          </div>
          <div>
            <div className="text-sm font-medium text-gray-900 leading-tight">{employee.name}</div>
            <div className="text-xs text-gray-400 mt-0.5">
              {employee.enrolledAt
                ? `Enrolled ${formatLastActivity(employee.enrolledAt)}`
                : 'Not enrolled'}
            </div>
          </div>
        </div>
      </td>

      {/* Email */}
      <td className="px-6 py-4 whitespace-nowrap">
        <a
          href={`mailto:${employee.email}`}
          className="text-sm text-indigo-600 hover:text-indigo-800 hover:underline transition-colors"
          onClick={(e) => e.stopPropagation()}
        >
          {employee.email}
        </a>
      </td>

      {/* Department */}
      <td className="px-6 py-4 whitespace-nowrap">
        <span className="text-sm text-gray-700">{employee.department || '—'}</span>
      </td>

      {/* Status badge */}
      <td className="px-6 py-4 whitespace-nowrap">
        <EmployeeStatusBadge status={employee.profileStatus} />
      </td>

      {/* Last activity */}
      <td className="px-6 py-4 whitespace-nowrap">
        <span className="text-sm text-gray-500">
          {formatLastActivity(employee.lastActivityAt)}
        </span>
      </td>

      {/* Connected models count */}
      <td className="px-6 py-4 whitespace-nowrap">
        {employee.connectedModels && employee.connectedModels.length > 0 ? (
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center min-w-[1.5rem] h-6 px-1.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
              {employee.connectedModels.length}
            </span>
            <span className="text-xs text-gray-400 hidden sm:block">
              {employee.connectedModels.length === 1 ? 'model' : 'models'}
            </span>
          </div>
        ) : (
          <span className="text-sm text-gray-400">—</span>
        )}
      </td>

      {/* Actions */}
      <td className="px-6 py-4 whitespace-nowrap">
        <button
          onClick={() => onEmployeeClick(employee.id)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 hover:text-indigo-700 border border-indigo-200 hover:border-indigo-300 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1"
        >
          View Details
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
        </button>
      </td>
    </tr>
  );
};

function getInitials(name: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export default EmployeeTable;