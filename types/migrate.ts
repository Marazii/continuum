export interface DiffItem {
  id: string;
  field: string;
  dimension: string;
  changeType: 'addition' | 'modification' | 'deletion';
  sourceValue: unknown | null;
  targetValue: unknown | null;
  label: string;
}

export interface MigrationDiff {
  sourceProfileId: string;
  targetModel: string;
  additions: DiffItem[];
  modifications: DiffItem[];
  deletions: DiffItem[];
  summary: {
    additions: number;
    modifications: number;
    deletions: number;
  };
}

export interface MigrationRecord {
  id: string;
  sourceModel: string;
  targetModel: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  createdAt: string;
  completedAt: string | null;
  successRate: number | null;
  profileId: string;
  errorMessage: string | null;
}

export interface MigrationProgressEvent {
  migrationId: string;
  step: string;
  percentComplete: number;
  status: 'running' | 'completed' | 'failed';
  errorMessage?: string;
}

export interface ConnectedModel {
  id: string;
  name: string;
  provider: string;
  isConnected: boolean;
}