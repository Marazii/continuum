'use client';

import React, { useState } from 'react';
import Link from 'next/link';

// ─── Types ───────────────────────────────────────────────────────────────────

interface Employee {
  id: string;
  name: string;
  email: string;
  department: string;
  role: string;
  accessLevel: 'read' | 'write' | 'admin';
  status: 'active' | 'suspended' | 'pending';
  lastActive: string;
  riskScore: number;
}

interface AnomalyAlert {
  id: string;
  employeeId: string;
  employeeName: string;
  type: string;
  description: string;
  timestamp: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  confidenceScore: number;
  resolved: boolean;
}

interface BackupSchedule {
  frequency: 'daily' | 'weekly' | 'monthly';
  time: string;
  timezone: string;
  retentionDays: number;
  encryptionEnabled: boolean;
}

// ─── Mock Data ────────────────────────────────────────────────────────────────

const MOCK_EMPLOYEES: Employee[] = [
  {
    id: '1',
    name: 'Alice Johnson',
    email: 'alice@corp.com',
    department: 'Engineering',
    role: 'Senior Engineer',
    accessLevel: 'write',
    status: 'active',
    lastActive: '2 mins ago',
    riskScore: 12,
  },
  {
    id: '2',
    name: 'Bob Martinez',
    email: 'bob@corp.com',
    department: 'Marketing',
    role: 'Marketing Lead',
    accessLevel: 'read',
    status: 'active',
    lastActive: '1 hour ago',
    riskScore: 34,
  },
  {
    id: '3',
    name: 'Carol White',
    email: 'carol@corp.com',
    department: 'HR',
    role: 'HR Director',
    accessLevel: 'admin',
    status: 'active',
    lastActive: '30 mins ago',
    riskScore: 8,
  },
  {
    id: '4',
    name: 'David Kim',
    email: 'david@corp.com',
    department: 'Sales',
    role: 'Account Executive',
    accessLevel: 'read',
    status: 'suspended',
    lastActive: '3 days ago',
    riskScore: 78,
  },
  {
    id: '5',
    name: 'Emma Davis',
    email: 'emma@corp.com',
    department: 'Engineering',
    role: 'Junior Engineer',
    accessLevel: 'read',
    status: 'pending',
    lastActive: 'Never',
    riskScore: 0,
  },
];

const MOCK_ALERTS: AnomalyAlert[] = [
  {
    id: 'a1',
    employeeId: '4',
    employeeName: 'David Kim',
    type: 'Unusual Data Export',
    description: 'Attempted to export 2.3 GB of customer records outside business hours.',
    timestamp: '2025-01-15T02:34:00Z',
    severity: 'critical',
    confidenceScore: 94,
    resolved: false,
  },
  {
    id: 'a2',
    employeeId: '2',
    employeeName: 'Bob Martinez',
    type: 'Multiple Failed Logins',
    description: 'Seven consecutive failed authentication attempts from new IP.',
    timestamp: '2025-01-15T08:12:00Z',
    severity: 'high',
    confidenceScore: 87,
    resolved: false,
  },
  {
    id: 'a3',
    employeeId: '1',
    employeeName: 'Alice Johnson',
    type: 'Privilege Escalation Attempt',
    description: 'Attempted to access admin panel without admin credentials.',
    timestamp: '2025-01-14T16:45:00Z',
    severity: 'medium',
    confidenceScore: 71,
    resolved: true,
  },
  {
    id: 'a4',
    employeeId: '3',
    employeeName: 'Carol White',
    type: 'Late-Night Access',
    description: 'Accessed sensitive HR records at 3 AM local time.',
    timestamp: '2025-01-13T03:05:00Z',
    severity: 'low',
    confidenceScore: 52,
    resolved: true,
  },
];

const INITIAL_SCHEDULE: BackupSchedule = {
  frequency: 'daily',
  time: '02:00',
  timezone: 'UTC',
  retentionDays: 30,
  encryptionEnabled: true,
};

// ─── Helper Components ────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: Employee['status'] }) {
  const config = {
    active: 'bg-green-100 text-green-800',
    suspended: 'bg-red-100 text-red-800',
    pending: 'bg-yellow-100 text-yellow-800',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${config[status]}`}
    >
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function AccessBadge({ level }: { level: Employee['accessLevel'] }) {
  const config = {
    read: 'bg-blue-100 text-blue-800',
    write: 'bg-purple-100 text-purple-800',
    admin: 'bg-orange-100 text-orange-800',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${config[level]}`}
    >
      {level.charAt(0).toUpperCase() + level.slice(1)}
    </span>
  );
}

function SeverityBadge({ severity }: { severity: AnomalyAlert['severity'] }) {
  const config = {
    low: 'bg-gray-100 text-gray-700',
    medium: 'bg-yellow-100 text-yellow-800',
    high: 'bg-orange-100 text-orange-800',
    critical: 'bg-red-100 text-red-800',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${config[severity]}`}
    >
      {severity.toUpperCase()}
    </span>
  );
}

function RiskScore({ score }: { score: number }) {
  const color =
    score >= 70 ? 'text-red-600' : score >= 40 ? 'text-yellow-600' : 'text-green-600';
  return <span className={`font-bold text-sm ${color}`}>{score}</span>;
}

function MobileTopBar({
  title,
  showBack,
  backHref,
  actions,
}: {
  title: string;
  showBack?: boolean;
  backHref?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="md:hidden fixed top-0 left-0 right-0 z-40 bg-white border-b border-gray-200 h-14 flex items-center px-4 gap-3">
      {showBack && backHref && (
        <Link
          href={backHref}
          className="flex items-center justify-center min-w-[44px] min-h-[44px] -ml-2 text-gray-600 hover:text-gray-900"
          aria-label="Go back"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </Link>
      )}
      <h1 className="flex-1 text-base font-semibold text-gray-900 truncate text-center">
        {title}
      </h1>
      {actions ? (
        <div className="flex items-center gap-1">{actions}</div>
      ) : (
        <div className="min-w-[44px]" />
      )}
    </div>
  );
}

// ─── Employee Table (Responsive) ──────────────────────────────────────────────

function EmployeeTable({
  employees,
  onSuspend,
  onActivate,
}: {
  employees: Employee[];
  onSuspend: (id: string) => void;
  onActivate: (id: string) => void;
}) {
  return (
    <>
      {/* ── Desktop Table ─────────────────────────────────────────────────── */}
      <div className="hidden md:block overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Employee
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Department
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Access
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Last Active
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Risk
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {employees.map((emp) => (
              <tr key={emp.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3">
                  <div>
                    <div className="text-sm font-medium text-gray-900">{emp.name}</div>
                    <div className="text-xs text-gray-500">{emp.email}</div>
                  </div>
                </td>
                <td className="px-4 py-3 text-sm text-gray-600">{emp.department}</td>
                <td className="px-4 py-3">
                  <AccessBadge level={emp.accessLevel} />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={emp.status} />
                </td>
                <td className="px-4 py-3 text-sm text-gray-600">{emp.lastActive}</td>
                <td className="px-4 py-3">
                  <RiskScore score={emp.riskScore} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    {emp.status === 'active' ? (
                      <button
                        onClick={() => onSuspend(emp.id)}
                        className="text-xs px-2 py-1 rounded bg-red-50 text-red-700 hover:bg-red-100 min-h-[32px] transition-colors"
                      >
                        Suspend
                      </button>
                    ) : emp.status === 'suspended' ? (
                      <button
                        onClick={() => onActivate(emp.id)}
                        className="text-xs px-2 py-1 rounded bg-green-50 text-green-700 hover:bg-green-100 min-h-[32px] transition-colors"
                      >
                        Activate
                      </button>
                    ) : null}
                    <button className="text-xs px-2 py-1 rounded bg-gray-50 text-gray-700 hover:bg-gray-100 min-h-[32px] transition-colors">
                      Edit
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Mobile Card List ───────────────────────────────────────────────── */}
      <div className="md:hidden divide-y divide-gray-200">
        {employees.map((emp) => (
          <div key={emp.id} className="p-4 bg-white hover:bg-gray-50 transition-colors">
            {/* Header row */}
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-gray-900 truncate">{emp.name}</p>
                <p className="text-xs text-gray-500 truncate">{emp.email}</p>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <SeverityBadge
                  severity={
                    emp.riskScore >= 70
                      ? 'critical'
                      : emp.riskScore >= 40
                      ? 'high'
                      : emp.riskScore >= 20
                      ? 'medium'
                      : 'low'
                  }
                />
              </div>
            </div>

            {/* Detail grid */}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 mb-3">
              <div>
                <dt className="text-xs text-gray-400 uppercase tracking-wide">Department</dt>
                <dd className="text-sm text-gray-700 mt-0.5">{emp.department}</dd>
              </div>
              <div>
                <dt className="text-xs text-gray-400 uppercase tracking-wide">Role</dt>
                <dd className="text-sm text-gray-700 mt-0.5">{emp.role}</dd>
              </div>
              <div>
                <dt className="text-xs text-gray-400 uppercase tracking-wide">Access</dt>
                <dd className="mt-0.5">
                  <AccessBadge level={emp.accessLevel} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-gray-400 uppercase tracking-wide">Status</dt>
                <dd className="mt-0.5">
                  <StatusBadge status={emp.status} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-gray-400 uppercase tracking-wide">Last Active</dt>
                <dd className="text-sm text-gray-700 mt-0.5">{emp.lastActive}</dd>
              </div>
              <div>
                <dt className="text-xs text-gray-400 uppercase tracking-wide">Risk Score</dt>
                <dd className="mt-0.5">
                  <RiskScore score={emp.riskScore} />
                </dd>
              </div>
            </dl>

            {/* Action buttons */}
            <div className="flex gap-2">
              {emp.status === 'active' ? (
                <button
                  onClick={() => onSuspend(emp.id)}
                  className="flex-1 min-h-[44px] text-sm rounded-lg bg-red-50 text-red-700 hover:bg-red-100 font-medium transition-colors"
                >
                  Suspend
                </button>
              ) : emp.status === 'suspended' ? (
                <button
                  onClick={() => onActivate(emp.id)}
                  className="flex-1 min-h-[44px] text-sm rounded-lg bg-green-50 text-green-700 hover:bg-green-100 font-medium transition-colors"
                >
                  Activate
                </button>
              ) : (
                <div className="flex-1" />
              )}
              <button className="flex-1 min-h-[44px] text-sm rounded-lg bg-gray-50 text-gray-700 hover:bg-gray-100 font-medium transition-colors">
                Edit
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

// ─── Anomaly Alert Feed ───────────────────────────────────────────────────────

function AnomalyFeed({
  alerts,
  onResolve,
}: {
  alerts: AnomalyAlert[];
  onResolve: (id: string) => void;
}) {
  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-3">
      {alerts.map((alert) => (
        <div
          key={alert.id}
          className={`rounded-xl border p-4 transition-opacity ${
            alert.resolved ? 'opacity-60 border-gray-200 bg-gray-50' : 'border-gray-300 bg-white'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <SeverityBadge severity={alert.severity} />
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                  {alert.confidenceScore}% confidence
                </span>
                {alert.resolved && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-50 text-green-700">
                    Resolved
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold text-gray-900">{alert.type}</p>
              <p className="text-xs text-gray-500 mt-0.5">
                {alert.employeeName} · {formatDate(alert.timestamp)}
              </p>
              <p className="text-sm text-gray-600 mt-2 leading-relaxed">{alert.description}</p>
            </div>
          </div>
          {!alert.resolved && (
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => onResolve(alert.id)}
                className="flex-1 sm:flex-none min-h-[44px] px-4 text-sm rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 font-medium transition-colors"
              >
                Mark Resolved
              </button>
              <button className="flex-1 sm:flex-none min-h-[44px] px-4 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 font-medium transition-colors">
                Investigate
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Backup Scheduler ─────────────────────────────────────────────────────────

function BackupScheduler({
  schedule,
  onChange,
  onSave,
  onRestore,
  isSaving,
  isRestoring,
}: {
  schedule: BackupSchedule;
  onChange: (s: BackupSchedule) => void;
  onSave: () => void;
  onRestore: () => void;
  isSaving: boolean;
  isRestoring: boolean;
}) {
  return (
    <div className="space-y-4">
      {/* Frequency */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">Backup Frequency</label>
        <select
          value={schedule.frequency}
          onChange={(e) => onChange({ ...schedule, frequency: e.target.value as BackupSchedule['frequency'] })}
          className="w-full min-h-[44px] px-3 py-2 text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
        >
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      </div>

      {/* Time + Timezone */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Backup Time</label>
          <input
            type="time"
            value={schedule.time}
            onChange={(e) => onChange({ ...schedule, time: e.target.value })}
            className="w-full min-h-[44px] px-3 py-2 text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Timezone</label>
          <select
            value={schedule.timezone}
            onChange={(e) => onChange({ ...schedule, timezone: e.target.value })}
            className="w-full min-h-[44px] px-3 py-2 text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
          >
            <option value="UTC">UTC</option>
            <option value="America/New_York">Eastern (ET)</option>
            <option value="America/Los_Angeles">Pacific (PT)</option>
            <option value="Europe/London">London (GMT)</option>
            <option value="Asia/Tokyo">Tokyo (JST)</option>
          </select>
        </div>
      </div>

      {/* Retention */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">
          Retention Period (days)
        </label>
        <input
          type="number"
          min={1}
          max={365}
          value={schedule.retentionDays}
          onChange={(e) => onChange({ ...schedule, retentionDays: Number(e.target.value) })}
          className="w-full min-h-[44px] px-3 py-2 text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      {/* Encryption toggle */}
      <div className="flex items-center justify-between py-1">
        <div>
          <p className="text-sm font-medium text-gray-700">Encryption at Rest</p>
          <p className="text-xs text-gray-500">AES-256 encryption for backup files</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={schedule.encryptionEnabled}
          onClick={() => onChange({ ...schedule, encryptionEnabled: !schedule.encryptionEnabled })}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
            schedule.encryptionEnabled ? 'bg-indigo-600' : 'bg-gray-200'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              schedule.encryptionEnabled ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Action buttons */}
      <div className="flex flex-col sm:flex-row gap-3 pt-2">
        <button
          onClick={onSave}
          disabled={isSaving}
          className="w-full sm:w-auto flex-1 sm:flex-none min-h-[44px] px-6 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isSaving ? 'Saving…' : 'Save Schedule'}
        </button>
        <button
          onClick={onRestore}
          disabled={isRestoring}
          className="w-full sm:w-auto flex-1 sm:flex-none min-h-[44px] px-6 text-sm font-medium rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isRestoring ? 'Restoring…' : 'Restore Latest Backup'}
        </button>
      </div>
    </div>
  );
}

// ─── Stats Bar ────────────────────────────────────────────────────────────────

function StatsBar({ employees, alerts }: { employees: Employee[]; alerts: AnomalyAlert[] }) {
  const activeCount = employees.filter((e) => e.status === 'active').length;
  const suspendedCount = employees.filter((e) => e.status === 'suspended').length;
  const unresolvedAlerts = alerts.filter((a) => !a.resolved).length;
  const criticalAlerts = alerts.filter((a) => a.severity === 'critical' && !a.resolved).length;

  const stats = [
    { label: 'Active Users', value: activeCount, color: 'text-green-600' },
    { label: 'Suspended', value: suspendedCount, color: 'text-red-600' },
    { label: 'Open Alerts', value: unresolvedAlerts, color: 'text-orange-600' },
    { label: 'Critical', value: criticalAlerts, color: 'text-red-700' },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="bg-white rounded-xl border border-gray-200 p-4 text-center"
        >
          <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
          <p className="text-xs text-gray-500 mt-0.5">{stat.label}</p>
        </div>
      ))}
    </div>
  );
}

// ─── Tab Navigation ───────────────────────────────────────────────────────────

type TabId = 'employees' | 'alerts' | 'backup';

const TABS: { id: TabId; label: string }[] = [
  { id: 'employees', label: 'Employees' },
  { id: 'alerts', label: 'Anomaly Alerts' },
  { id: 'backup', label: 'Backup & Recovery' },
];

// ─── Main Page Component ──────────────────────────────────────────────────────

export default function EnterprisePage() {
  const [employees, setEmployees] = useState<Employee[]>(MOCK_EMPLOYEES);
  const [alerts, setAlerts] = useState<AnomalyAlert[]>(MOCK_ALERTS);
  const [schedule, setSchedule] = useState<BackupSchedule>(INITIAL_SCHEDULE);
  const [activeTab, setActiveTab] = useState<TabId>('employees');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [showOnlyUnresolved, setShowOnlyUnresolved] = useState(false);

  // Employee actions
  const handleSuspend = (id: string) => {
    setEmployees((prev) =>
      prev.map((e) => (e.id === id ? { ...e, status: 'suspended' } : e))
    );
  };

  const handleActivate = (id: string) => {
    setEmployees((prev) =>
      prev.map((e) => (e.id === id ? { ...e, status: 'active' } : e))
    );
  };

  // Alert actions
  const handleResolveAlert = (id: string) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, resolved: true } : a))
    );
  };

  // Backup actions
  const handleSaveSchedule = async () => {
    setIsSaving(true);
    await new Promise((r) => setTimeout(r, 1200));
    setIsSaving(false);
  };

  const handleRestore = async () => {
    setIsRestoring(true);
    await new Promise((r) => setTimeout(r, 2000));
    setIsRestoring(false);
  };

  // Filter employees by search
  const filteredEmployees = employees.filter((e) => {
    const q = searchQuery.toLowerCase();
    return (
      e.name.toLowerCase().includes(q) ||
      e.email.toLowerCase().includes(q) ||
      e.department.toLowerCase().includes(q) ||
      e.role.toLowerCase().includes(q)
    );
  });

  // Filter alerts
  const filteredAlerts = showOnlyUnresolved ? alerts.filter((a) => !a.resolved) : alerts;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile Top Bar */}
      <MobileTopBar
        title="Enterprise Shield"
        showBack
        backHref="/dashboard"
        actions={
          <button
            className="flex items-center justify-center min-w-[44px] min-h-[44px] text-gray-600 hover:text-gray-900"
            aria-label="Settings"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
          </button>
        }
      />

      {/* Page content wrapper — offset for mobile top bar */}
      <div className="pt-14 md:pt-0">
        <div className="max-w-6xl mx-auto px-4 py-6 md:py-8">
          {/* Desktop page header */}
          <div className="hidden md:flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Enterprise Shield</h1>
              <p className="text-sm text-gray-500 mt-1">
                Admin console · Employee management & anomaly detection
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-50 text-green-700 text-xs font-medium border border-green-200">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                System Healthy
              </span>
              <button className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors min-h-[44px]">
                + Add Employee
              </button>
            </div>
          </div>

          {/* Mobile page sub-header */}
          <div className="md:hidden mb-5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-50 text-green-700 text-xs font-medium border border-green-200">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              System Healthy
            </span>
            <button className="min-h-[44px] px-4 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors">
              + Add Employee
            </button>
          </div>

          {/* Stats */}
          <div className="mb-6">
            <StatsBar employees={employees} alerts={alerts} />
          </div>

          {/* Tabs */}
          <div className="flex overflow-x-auto gap-1 pb-1 mb-6 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-shrink-0 min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
                }`}
              >
                {tab.label}
                {tab.id === 'alerts' && (
                  <span
                    className={`ml-2 inline-flex items-center justify-center w-5 h-5 text-xs rounded-full font-semibold ${
                      activeTab === tab.id
                        ? 'bg-white text-indigo-600'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {alerts.filter((a) => !a.resolved).length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Tab panels */}
          {activeTab === 'employees' && (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              {/* Table toolbar */}
              <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <svg
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                  <input
                    type="text"
                    placeholder="Search employees…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full min-h-[44px] pl-9 pr-4 py-2 text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <button className="sm:w-auto w-full min-h-[44px] px-4 text-sm font-medium rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors whitespace-nowrap">
                  Export CSV
                </button>
              </div>

              {/* Responsive employee table / card list */}
              {filteredEmployees.length > 0 ? (
                <EmployeeTable
                  employees={filteredEmployees}
                  onSuspend={handleSuspend}
                  onActivate={handleActivate}
                />
              ) : (
                <div className="py-16 text-center text-gray-400">
                  <svg
                    className="w-12 h-12 mx-auto mb-3 text-gray-300"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                    />
                  </svg>
                  <p className="text-sm">No employees found.</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'alerts' && (
            <div>
              {/* Filter toolbar */}
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-gray-500">
                  {filteredAlerts.length} alert{filteredAlerts.length !== 1 ? 's' : ''}
                </p>
                <label className="flex items-center gap-2 cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={showOnlyUnresolved}
                    onChange={(e) => setShowOnlyUnresolved(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-sm text-gray-700">Show unresolved only</span>
                </label>
              </div>

              {filteredAlerts.length > 0 ? (
                <AnomalyFeed alerts={filteredAlerts} onResolve={handleResolveAlert} />
              ) : (
                <div className="py-16 text-center text-gray-400 bg-white rounded-xl border border-gray-200">
                  <svg
                    className="w-12 h-12 mx-auto mb-3 text-gray-300"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <p className="text-sm">All alerts resolved. Great work!</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'backup' && (
            <div className="bg-white rounded-xl border border-gray-200 p-4 md:p-6">
              <div className="mb-6">
                <h2 className="text-base font-semibold text-gray-900">Backup Schedule</h2>
                <p className="text-sm text-gray-500 mt-1">
                  Configure automated backups and recovery settings.
                </p>
              </div>

              {/* Last backup info */}
              <div className="flex flex-col sm:flex-row gap-3 sm:items-center p-3 bg-indigo-50 rounded-lg border border-indigo-100 mb-6">
                <div className="flex items-center gap-2.5 flex-1">
                  <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0">
                    <svg
                      className="w-4 h-4 text-indigo-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M5 12h14M12 5l7 7-7 7"
                      />
                    </svg>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-indigo-900">Last backup</p>
                    <p className="text-xs text-indigo-600">Jan 15, 2025 at 02:00 UTC · 847 MB</p>
                  </div>
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 self-start sm:self-center">
                  Successful
                </span>
              </div>

              <BackupScheduler
                schedule={schedule}
                onChange={setSchedule}
                onSave={handleSaveSchedule}
                onRestore={handleRestore}
                isSaving={isSaving}
                isRestoring={isRestoring}
              />
            </div>
          )}

          {/* Bottom padding for mobile nav */}
          <div className="h-20 md:h-0" />
        </div>
      </div>
    </div>
  );
}