import axios, { AxiosError } from 'axios';
import type {
  Employee,
  EmployeeListResponse,
  EmployeeDetail,
  BackupSchedule,
  Snapshot,
  AnomalyAlert,
  AnomalyListResponse,
  RestoreJobStatus,
} from '../../types/enterprise';

// ---------------------------------------------------------------------------
// Base client setup
// ---------------------------------------------------------------------------

/**
 * Retrieve the JWT token from storage, matching task 3 auth pattern.
 * Checks localStorage first, then falls back to sessionStorage.
 */
function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return (
    localStorage.getItem('token') ??
    localStorage.getItem('jwt') ??
    sessionStorage.getItem('token') ??
    sessionStorage.getItem('jwt') ??
    null
  );
}

const apiClient = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT to every request
apiClient.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers = config.headers ?? {};
    config.headers['Authorization'] = `Bearer ${token}`;
  }
  return config;
});

// Normalise error messages
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ message?: string; error?: string }>) => {
    const serverMessage =
      error.response?.data?.message ??
      error.response?.data?.error ??
      error.message ??
      'An unexpected error occurred';
    const enriched = new Error(serverMessage) as Error & { status?: number };
    enriched.status = error.response?.status;
    return Promise.reject(enriched);
  },
);

// ---------------------------------------------------------------------------
// Employee endpoints  (Task 19)
// ---------------------------------------------------------------------------

/**
 * Fetch a paginated list of employees with optional search / status filter.
 */
export async function fetchEmployees(params: {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
}): Promise<EmployeeListResponse> {
  const { page = 1, pageSize = 20, search, status } = params;

  const queryParams: Record<string, string | number> = {
    page,
    pageSize,
  };

  if (search && search.trim() !== '') {
    queryParams['search'] = search.trim();
  }

  if (status && status.trim() !== '') {
    queryParams['status'] = status.trim();
  }

  const response = await apiClient.get<EmployeeListResponse>(
    '/enterprise/employees',
    { params: queryParams },
  );

  return response.data;
}

/**
 * Fetch a single employee's detail including their LMEF profile summary.
 */
export async function fetchEmployeeDetail(employeeId: string): Promise<EmployeeDetail> {
  if (!employeeId) {
    throw new Error('employeeId is required');
  }

  const response = await apiClient.get<EmployeeDetail>(
    `/enterprise/employees/${encodeURIComponent(employeeId)}`,
  );

  return response.data;
}

/**
 * Enroll an employee in the EnterpriseShield system.
 */
export async function enrollEmployee(employeeId: string): Promise<Employee> {
  if (!employeeId) {
    throw new Error('employeeId is required');
  }

  const response = await apiClient.post<Employee>(
    `/enterprise/employees/${encodeURIComponent(employeeId)}/enroll`,
  );

  return response.data;
}

/**
 * Fetch the context inventory for a specific employee.
 * Returns the full EmployeeDetail object including contextInventory array.
 */
export async function fetchEmployeeContext(employeeId: string): Promise<EmployeeDetail> {
  if (!employeeId) {
    throw new Error('employeeId is required');
  }

  const response = await apiClient.get<EmployeeDetail>(
    `/enterprise/employees/${encodeURIComponent(employeeId)}/context`,
  );

  return response.data;
}

// ---------------------------------------------------------------------------
// Backup scheduling endpoints  (Task 20)
// ---------------------------------------------------------------------------

/**
 * Retrieve the current organisation-level backup schedule configuration.
 */
export async function fetchBackupSchedule(): Promise<BackupSchedule> {
  const response = await apiClient.get<BackupSchedule>('/enterprise/backup/schedule');
  return response.data;
}

/**
 * Update the organisation-level backup schedule configuration.
 * Accepts a partial object; only provided fields are updated.
 */
export async function updateBackupSchedule(
  schedule: Partial<BackupSchedule>,
): Promise<BackupSchedule> {
  if (!schedule || Object.keys(schedule).length === 0) {
    throw new Error('At least one schedule field must be provided');
  }

  const response = await apiClient.put<BackupSchedule>(
    '/enterprise/backup/schedule',
    schedule,
  );

  return response.data;
}

/**
 * List all snapshots available for a specific employee.
 */
export async function fetchSnapshots(employeeId: string): Promise<Snapshot[]> {
  if (!employeeId) {
    throw new Error('employeeId is required');
  }

  const response = await apiClient.get<Snapshot[]>(
    `/enterprise/backup/snapshots/${encodeURIComponent(employeeId)}`,
  );

  return response.data;
}

// ---------------------------------------------------------------------------
// Anomaly detection endpoints  (Task 23)
// ---------------------------------------------------------------------------

/**
 * Fetch the paginated anomaly alert feed, optionally filtered by status.
 */
export async function fetchAnomalyAlerts(params: {
  page?: number;
  pageSize?: number;
  status?: 'active' | 'dismissed';
}): Promise<AnomalyListResponse> {
  const { page = 1, pageSize = 20, status } = params;

  const queryParams: Record<string, string | number> = {
    page,
    pageSize,
  };

  if (status) {
    queryParams['status'] = status;
  }

  const response = await apiClient.get<AnomalyListResponse>(
    '/enterprise/anomalies',
    { params: queryParams },
  );

  return response.data;
}

/**
 * Fetch a single anomaly alert including its confidence score breakdown.
 */
export async function fetchAnomalyAlertDetail(alertId: string): Promise<AnomalyAlert> {
  if (!alertId) {
    throw new Error('alertId is required');
  }

  const response = await apiClient.get<AnomalyAlert>(
    `/enterprise/anomalies/${encodeURIComponent(alertId)}`,
  );

  return response.data;
}

/**
 * Dismiss an anomaly alert, removing it from the active feed.
 */
export async function dismissAlert(alertId: string): Promise<void> {
  if (!alertId) {
    throw new Error('alertId is required');
  }

  await apiClient.post(
    `/enterprise/anomalies/${encodeURIComponent(alertId)}/dismiss`,
  );
}

// ---------------------------------------------------------------------------
// Recovery endpoints  (Task 21)
// ---------------------------------------------------------------------------

/**
 * Initiate a point-in-time context restore for an employee from a specific snapshot.
 * Returns a jobId that can be polled via fetchRestoreStatus.
 */
export async function initiateRestore(
  employeeId: string,
  snapshotId: string,
): Promise<{ jobId: string }> {
  if (!employeeId) {
    throw new Error('employeeId is required');
  }
  if (!snapshotId) {
    throw new Error('snapshotId is required');
  }

  const response = await apiClient.post<{ jobId: string }>(
    '/enterprise/recovery/restore',
    { employeeId, snapshotId },
  );

  return response.data;
}

/**
 * Poll the status of a restore job by its jobId.
 */
export async function fetchRestoreStatus(jobId: string): Promise<RestoreJobStatus> {
  if (!jobId) {
    throw new Error('jobId is required');
  }

  const response = await apiClient.get<RestoreJobStatus>(
    `/enterprise/recovery/status/${encodeURIComponent(jobId)}`,
  );

  return response.data;
}

// ---------------------------------------------------------------------------
// Polling helper
// ---------------------------------------------------------------------------

/**
 * Poll a restore job until it reaches a terminal state ('completed' | 'failed').
 *
 * @param jobId          The job ID returned by initiateRestore.
 * @param intervalMs     Polling interval in milliseconds (default 3000).
 * @param timeoutMs      Maximum total wait time in milliseconds (default 300000 = 5 min).
 * @param onStatusUpdate Optional callback invoked on each status poll with the current status.
 * @returns              The final RestoreJobStatus object.
 */
export async function pollRestoreStatus(
  jobId: string,
  intervalMs = 3_000,
  timeoutMs = 300_000,
  onStatusUpdate?: (status: RestoreJobStatus) => void,
): Promise<RestoreJobStatus> {
  const terminalStatuses: RestoreJobStatus['status'][] = ['completed', 'failed'];
  const startedAt = Date.now();

  return new Promise<RestoreJobStatus>((resolve, reject) => {
    const poll = async () => {
      if (Date.now() - startedAt >= timeoutMs) {
        reject(new Error(`Restore job ${jobId} timed out after ${timeoutMs}ms`));
        return;
      }

      try {
        const status = await fetchRestoreStatus(jobId);

        if (onStatusUpdate) {
          onStatusUpdate(status);
        }

        if (terminalStatuses.includes(status.status)) {
          resolve(status);
        } else {
          setTimeout(poll, intervalMs);
        }
      } catch (err) {
        reject(err);
      }
    };

    poll();
  });
}