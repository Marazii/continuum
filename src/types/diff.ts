export type ChangeType = 'addition' | 'modification' | 'deletion';

export interface DiffEntry {
  field: string;
  dimension: string;
  sourceValue: unknown;
  targetValue: unknown;
}

export interface ProfileDiff {
  sourceProfileId: string;
  targetProfileId: string;
  sourceVersion: number;
  targetVersion: number;
  generatedAt: string;
  additions: DiffEntry[];
  modifications: DiffEntry[];
  deletions: DiffEntry[];
  summary: {
    totalChanges: number;
    additionCount: number;
    modificationCount: number;
    deletionCount: number;
  };
}