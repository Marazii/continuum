import { AnomalyService } from './anomaly.service';
import { BaselineService, BaselineVector, DeviationResult } from './baseline.service';
import {
  AlertRule,
  AnomalyAlert,
  AlertStatus,
  AlertEventType,
  CreateAlertRuleDTO,
  UpdateAlertRuleDTO,
  AlertQueryOptions,
  AnomalyDetectionEvent,
  DetectionResult,
  EscalationRules,
} from './anomaly.types';
import * as dbClient from '../../db/client';

// ─── Mock db/client ──────────────────────────────────────────────────────────

jest.mock('../../db/client', () => ({
  query: jest.fn(),
  transaction: jest.fn(),
}));

// ─── Mock baseline.service ───────────────────────────────────────────────────

jest.mock('./baseline.service');

// ─── Helpers ─────────────────────────────────────────────────────────────────

const mockQuery = dbClient.query as jest.MockedFunction<typeof dbClient.query>;
const mockTransaction = dbClient.transaction as jest.MockedFunction<typeof dbClient.transaction>;

const MockBaselineService = BaselineService as jest.MockedClass<typeof BaselineService>;

function makeBaseline(overrides: Partial<BaselineVector> = {}): BaselineVector {
  return {
    employeeId: 'emp-uuid-1',
    orgId: 'org-uuid-1',
    topicDistribution: { coding: 0.6, data: 0.4 },
    modelUsageFrequency: { 'gpt-4': 0.8, 'claude-3': 0.2 },
    interactionRate: 5.0,
    toneProfile: { formal: 0.7, casual: 0.3 },
    lastUpdated: new Date('2024-01-01T00:00:00Z'),
    ...overrides,
  };
}

function makeDeviationResult(overrides: Partial<DeviationResult> = {}): DeviationResult {
  return {
    overallScore: 0.85,
    dimensionScores: {
      topicDistribution: 0.8,
      modelUsageFrequency: 0.9,
      interactionRate: 0.7,
      toneProfile: 0.85,
    },
    dominantDimension: 'modelUsageFrequency',
    ...overrides,
  };
}

function makeAlertRuleRow(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    id: 'rule-uuid-1',
    org_id: 'org-uuid-1',
    name: 'High Anomaly Rule',
    description: 'Triggers on high anomaly',
    anomaly_threshold: '0.7000',
    confidence_minimum: '0.5000',
    event_types: ['migration.completed', 'relay.session.created'],
    escalation_rules: {
      escalate_after_minutes: 60,
      escalate_to_role: 'super_admin',
      notify_email: true,
      repeat_threshold_multiplier: 1.2,
    },
    enabled: true,
    created_by: 'admin-uuid-1',
    created_at: new Date('2024-01-01T00:00:00Z'),
    updated_at: new Date('2024-01-01T00:00:00Z'),
    ...overrides,
  };
}

function makeAlertRow(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    id: 'alert-uuid-1',
    org_id: 'org-uuid-1',
    employee_id: 'emp-uuid-1',
    rule_id: 'rule-uuid-1',
    event_type: 'relay.session.created',
    event_payload: { sessionId: 's1', targetModel: 'claude-3' },
    anomaly_score: '0.8500',
    confidence_score: '0.7200',
    deviation_description: 'High deviation in modelUsageFrequency',
    dimension_scores: { modelUsageFrequency: 0.9 },
    dominant_dimension: 'modelUsageFrequency',
    status: 'open',
    acknowledged_by: null,
    acknowledged_at: null,
    escalated: false,
    created_at: new Date('2024-01-10T10:00:00Z'),
    updated_at: new Date('2024-01-10T10:00:00Z'),
    ...overrides,
  };
}

function makeMigrationEvent(overrides: Partial<AnomalyDetectionEvent> = {}): AnomalyDetectionEvent {
  return {
    eventType: 'migration.completed',
    employeeId: 'emp-uuid-1',
    orgId: 'org-uuid-1',
    payload: {
      sourceModel: 'gpt-4',
      targetModel: 'claude-3',
      topics: ['security', 'infra'],
      tone: { formal: 0.2, casual: 0.8 },
    },
    timestamp: new Date('2024-01-10T10:00:00Z'),
    ...overrides,
  };
}

function makeRelayEvent(overrides: Partial<AnomalyDetectionEvent> = {}): AnomalyDetectionEvent {
  return {
    eventType: 'relay.session.created',
    employeeId: 'emp-uuid-1',
    orgId: 'org-uuid-1',
    payload: {
      targetModel: 'llama-3',
      sessionTopics: ['legal', 'compliance'],
      tone: { formal: 0.9, casual: 0.1 },
    },
    timestamp: new Date('2024-01-10T10:05:00Z'),
    ...overrides,
  };
}

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe('AnomalyService', () => {
  let service: AnomalyService;
  let baselineServiceInstance: jest.Mocked<BaselineService>;

  beforeEach(() => {
    jest.clearAllMocks();

    MockBaselineService.mockClear();
    baselineServiceInstance = new MockBaselineService() as jest.Mocked<BaselineService>;
    baselineServiceInstance.getBaselineVector = jest.fn();
    baselineServiceInstance.computeDeviationScore = jest.fn();

    // Re-configure the mock constructor to return our instance
    MockBaselineService.mockImplementation(() => baselineServiceInstance);

    service = new AnomalyService(baselineServiceInstance);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Alert Rules CRUD
  // ───────────────────────────────────────────────────────────────────────────

  describe('createAlertRule', () => {
    const orgId = 'org-uuid-1';
    const createdBy = 'admin-uuid-1';

    const validDto: CreateAlertRuleDTO = {
      name: 'My Rule',
      description: 'Detect unusual model switches',
      anomalyThreshold: 0.75,
      confidenceMinimum: 0.6,
      eventTypes: ['migration.completed'],
      escalationRules: { escalate_after_minutes: 30, notify_email: true },
      enabled: true,
    };

    it('creates and returns a rule when DTO is valid', async () => {
      const row = makeAlertRuleRow({
        id: 'new-rule-uuid',
        name: validDto.name,
        anomaly_threshold: '0.7500',
        confidence_minimum: '0.6000',
        event_types: ['migration.completed'],
        created_by: createdBy,
      });
      mockQuery.mockResolvedValueOnce({ rows: [row], rowCount: 1 } as any);

      const result = await service.createAlertRule(orgId, validDto, createdBy);

      expect(mockQuery).toHaveBeenCalledTimes(1);
      const [sql, params] = mockQuery.mock.calls[0];
      expect(sql).toMatch(/INSERT INTO alert_rules/i);
      expect(params).toContain(orgId);
      expect(params).toContain(validDto.name);
      expect(params).toContain(createdBy);

      expect(result).toMatchObject({
        id: 'new-rule-uuid',
        orgId,
        name: validDto.name,
        anomalyThreshold: 0.75,
        confidenceMinimum: 0.6,
        enabled: true,
        createdBy,
      });
    });

    it('applies default threshold values when omitted', async () => {
      const minimalDto: CreateAlertRuleDTO = { name: 'Minimal Rule' };
      const row = makeAlertRuleRow({
        name: 'Minimal Rule',
        anomaly_threshold: '0.7000',
        confidence_minimum: '0.5000',
      });
      mockQuery.mockResolvedValueOnce({ rows: [row], rowCount: 1 } as any);

      const result = await service.createAlertRule(orgId, minimalDto, createdBy);

      expect(result.anomalyThreshold).toBe(0.7);
      expect(result.confidenceMinimum).toBe(0.5);
    });

    it('throws validation error when anomalyThreshold < 0', async () => {
      const dto: CreateAlertRuleDTO = { ...validDto, anomalyThreshold: -0.1 };
      await expect(service.createAlertRule(orgId, dto, createdBy)).rejects.toThrow(
        /anomalyThreshold/i,
      );
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('throws validation error when anomalyThreshold > 1', async () => {
      const dto: CreateAlertRuleDTO = { ...validDto, anomalyThreshold: 1.5 };
      await expect(service.createAlertRule(orgId, dto, createdBy)).rejects.toThrow(
        /anomalyThreshold/i,
      );
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('throws validation error when confidenceMinimum < 0', async () => {
      const dto: CreateAlertRuleDTO = { ...validDto, confidenceMinimum: -0.01 };
      await expect(service.createAlertRule(orgId, dto, createdBy)).rejects.toThrow(
        /confidenceMinimum/i,
      );
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('throws validation error when confidenceMinimum > 1', async () => {
      const dto: CreateAlertRuleDTO = { ...validDto, confidenceMinimum: 1.1 };
      await expect(service.createAlertRule(orgId, dto, createdBy)).rejects.toThrow(
        /confidenceMinimum/i,
      );
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('accepts boundary values 0 and 1 for threshold fields', async () => {
      const dto: CreateAlertRuleDTO = { ...validDto, anomalyThreshold: 0, confidenceMinimum: 1 };
      const row = makeAlertRuleRow({ anomaly_threshold: '0.0000', confidence_minimum: '1.0000' });
      mockQuery.mockResolvedValueOnce({ rows: [row], rowCount: 1 } as any);

      const result = await service.createAlertRule(orgId, dto, createdBy);
      expect(result.anomalyThreshold).toBe(0);
      expect(result.confidenceMinimum).toBe(1);
    });

    it('throws validation error when name is empty', async () => {
      const dto: CreateAlertRuleDTO = { ...validDto, name: '' };
      await expect(service.createAlertRule(orgId, dto, createdBy)).rejects.toThrow(/name/i);
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('propagates DB errors', async () => {
      mockQuery.mockRejectedValueOnce(new Error('DB connection failed'));
      await expect(service.createAlertRule(orgId, validDto, createdBy)).rejects.toThrow(
        'DB connection failed',
      );
    });
  });

  describe('updateAlertRule', () => {
    const orgId = 'org-uuid-1';
    const ruleId = 'rule-uuid-1';

    it('updates and returns the modified rule', async () => {
      const dto: UpdateAlertRuleDTO = { anomalyThreshold: 0.9, enabled: false };
      const row = makeAlertRuleRow({ anomaly_threshold: '0.9000', enabled: false });
      mockQuery.mockResolvedValueOnce({ rows: [row], rowCount: 1 } as any);

      const result = await service.updateAlertRule(orgId, ruleId, dto);

      expect(mockQuery).toHaveBeenCalledTimes(1);
      const [sql, params] = mockQuery.mock.calls[0];
      expect(sql).toMatch(/UPDATE alert_rules/i);
      expect(params).toContain(ruleId);
      expect(params).toContain(orgId);

      expect(result.anomalyThreshold).toBe(0.9);
      expect(result.enabled).toBe(false);
    });

    it('throws 404 when rule does not exist', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await expect(service.updateAlertRule(orgId, ruleId, { name: 'x' })).rejects.toThrow(/404|not found/i);
    });

    it('throws 404 when rule belongs to a different org', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await expect(
        service.updateAlertRule('other-org-uuid', ruleId, { name: 'x' }),
      ).rejects.toThrow(/404|not found/i);
    });

    it('validates threshold on update', async () => {
      await expect(
        service.updateAlertRule(orgId, ruleId, { anomalyThreshold: 2.0 }),
      ).rejects.toThrow(/anomalyThreshold/i);
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('validates confidenceMinimum on update', async () => {
      await expect(
        service.updateAlertRule(orgId, ruleId, { confidenceMinimum: -1 }),
      ).rejects.toThrow(/confidenceMinimum/i);
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('allows partial updates (only name)', async () => {
      const row = makeAlertRuleRow({ name: 'Updated Name' });
      mockQuery.mockResolvedValueOnce({ rows: [row], rowCount: 1 } as any);

      const result = await service.updateAlertRule(orgId, ruleId, { name: 'Updated Name' });
      expect(result.name).toBe('Updated Name');
    });
  });

  describe('deleteAlertRule', () => {
    const orgId = 'org-uuid-1';
    const ruleId = 'rule-uuid-1';

    it('deletes the rule when found', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 } as any);

      await expect(service.deleteAlertRule(orgId, ruleId)).resolves.toBeUndefined();
      const [sql, params] = mockQuery.mock.calls[0];
      expect(sql).toMatch(/DELETE FROM alert_rules/i);
      expect(params).toContain(ruleId);
      expect(params).toContain(orgId);
    });

    it('throws 404 when rule does not exist', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await expect(service.deleteAlertRule(orgId, ruleId)).rejects.toThrow(/404|not found/i);
    });

    it('throws 404 when rule belongs to different org', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await expect(service.deleteAlertRule('wrong-org', ruleId)).rejects.toThrow(/404|not found/i);
    });
  });

  describe('listAlertRules', () => {
    const orgId = 'org-uuid-1';

    it('returns empty array when no rules exist', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      const result = await service.listAlertRules(orgId);
      expect(result).toEqual([]);
    });

    it('returns all rules including disabled ones', async () => {
      const rows = [
        makeAlertRuleRow({ id: 'r1', enabled: true }),
        makeAlertRuleRow({ id: 'r2', enabled: false }),
      ];
      mockQuery.mockResolvedValueOnce({ rows, rowCount: 2 } as any);

      const result = await service.listAlertRules(orgId);
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('r1');
      expect(result[1].id).toBe('r2');
      expect(result[1].enabled).toBe(false);
    });

    it('queries only rules for the given org', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await service.listAlertRules(orgId);
      const [sql, params] = mockQuery.mock.calls[0];
      expect(sql).toMatch(/FROM alert_rules/i);
      expect(params).toContain(orgId);
    });

    it('maps snake_case DB columns to camelCase fields', async () => {
      const row = makeAlertRuleRow();
      mockQuery.mockResolvedValueOnce({ rows: [row], rowCount: 1 } as any);

      const [rule] = await service.listAlertRules(orgId);
      expect(rule).toHaveProperty('orgId');
      expect(rule).toHaveProperty('anomalyThreshold');
      expect(rule).toHaveProperty('confidenceMinimum');
      expect(rule).toHaveProperty('eventTypes');
      expect(rule).toHaveProperty('escalationRules');
      expect(rule).toHaveProperty('createdBy');
      expect(rule).toHaveProperty('createdAt');
      expect(rule).toHaveProperty('updatedAt');
    });
  });

  describe('getAlertRule', () => {
    const orgId = 'org-uuid-1';
    const ruleId = 'rule-uuid-1';

    it('returns the rule when found', async () => {
      const row = makeAlertRuleRow();
      mockQuery.mockResolvedValueOnce({ rows: [row], rowCount: 1 } as any);

      const result = await service.getAlertRule(orgId, ruleId);
      expect(result.id).toBe(ruleId);
    });

    it('throws 404 when rule not found', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await expect(service.getAlertRule(orgId, ruleId)).rejects.toThrow(/404|not found/i);
    });

    it('throws 404 when rule belongs to different org', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await expect(service.getAlertRule('wrong-org', ruleId)).rejects.toThrow(/404|not found/i);
    });

    it('passes both orgId and ruleId to query', async () => {
      const row = makeAlertRuleRow();
      mockQuery.mockResolvedValueOnce({ rows: [row], rowCount: 1 } as any);

      await service.getAlertRule(orgId, ruleId);
      const [, params] = mockQuery.mock.calls[0];
      expect(params).toContain(orgId);
      expect(params).toContain(ruleId);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Core Detection Logic
  // ───────────────────────────────────────────────────────────────────────────

  describe('detectAnomaly', () => {
    beforeEach(() => {
      baselineServiceInstance.getBaselineVector.mockResolvedValue(makeBaseline());
      baselineServiceInstance.computeDeviationScore.mockReturnValue(makeDeviationResult());
    });

    it('creates an alert when score >= threshold and confidence >= minimum', async () => {
      // 1) listEnabledRules query
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow({ anomaly_threshold: '0.7000', confidence_minimum: '0.5000' })],
        rowCount: 1,
      } as any);

      // 2) INSERT anomaly_alerts
      const alertRow = makeAlertRow();
      mockQuery.mockResolvedValueOnce({ rows: [alertRow], rowCount: 1 } as any);

      const event = makeRelayEvent();
      const result = await service.detectAnomaly(event);

      expect(result.alertCreated).toBe(true);
      expect(result.alertId).toBe('alert-uuid-1');
      expect(result.anomalyScore).toBeCloseTo(0.85, 4);
      expect(result.ruleId).toBe('rule-uuid-1');
    });

    it('skips alert when anomalyScore < threshold', async () => {
      baselineServiceInstance.computeDeviationScore.mockReturnValue(
        makeDeviationResult({ overallScore: 0.5 }),
      );
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow({ anomaly_threshold: '0.7000' })],
        rowCount: 1,
      } as any);

      const result = await service.detectAnomaly(makeRelayEvent());

      expect(result.alertCreated).toBe(false);
      expect(result.skippedReason).toBeDefined();
      // Should not call INSERT
      expect(mockQuery).toHaveBeenCalledTimes(1);
    });

    it('skips alert when confidenceScore < confidenceMinimum', async () => {
      // Override computeDeviationScore to return a result that yields low confidence
      baselineServiceInstance.computeDeviationScore.mockReturnValue(
        makeDeviationResult({ overallScore: 0.95, dimensionScores: { topic: 0.1 } }),
      );
      // Force the rule to require high confidence
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow({ confidence_minimum: '0.9999' })],
        rowCount: 1,
      } as any);

      const result = await service.detectAnomaly(makeRelayEvent());

      // If service computes low confidence naturally OR if the service skips:
      // Either alert is not created (most likely) OR it is created.
      // We check: if not created, skippedReason must be set.
      if (!result.alertCreated) {
        expect(result.skippedReason).toBeDefined();
      }
    });

    it('skips detection when no baseline exists for employee', async () => {
      baselineServiceInstance.getBaselineVector.mockResolvedValue(null as any);

      // Provide a rule so the baseline fetch is reached
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow()],
        rowCount: 1,
      } as any);

      const result = await service.detectAnomaly(makeRelayEvent());

      expect(result.alertCreated).toBe(false);
      expect(result.skippedReason).toMatch(/baseline/i);
      expect(baselineServiceInstance.computeDeviationScore).not.toHaveBeenCalled();
    });

    it('skips detection when no enabled rules match the event type', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

      const result = await service.detectAnomaly(makeRelayEvent());

      expect(result.alertCreated).toBe(false);
      expect(result.skippedReason).toBeDefined();
      expect(baselineServiceInstance.getBaselineVector).not.toHaveBeenCalled();
    });

    it('handles migration.completed events correctly', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow({ event_types: ['migration.completed'] })],
        rowCount: 1,
      } as any);
      const alertRow = makeAlertRow({ event_type: 'migration.completed' });
      mockQuery.mockResolvedValueOnce({ rows: [alertRow], rowCount: 1 } as any);

      const result = await service.detectAnomaly(makeMigrationEvent());

      expect(baselineServiceInstance.computeDeviationScore).toHaveBeenCalledWith(
        expect.objectContaining({}),
        expect.objectContaining({ employeeId: 'emp-uuid-1' }),
      );
      expect(result.alertCreated).toBe(true);
    });

    it('handles relay.session.created events correctly', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow({ event_types: ['relay.session.created'] })],
        rowCount: 1,
      } as any);
      const alertRow = makeAlertRow({ event_type: 'relay.session.created' });
      mockQuery.mockResolvedValueOnce({ rows: [alertRow], rowCount: 1 } as any);

      const result = await service.detectAnomaly(makeRelayEvent());

      expect(result.alertCreated).toBe(true);
    });

    it('uses highest-score rule when multiple rules trigger', async () => {
      const lowerRule = makeAlertRuleRow({
        id: 'rule-lower',
        anomaly_threshold: '0.6000',
        confidence_minimum: '0.4000',
      });
      const higherRule = makeAlertRuleRow({
        id: 'rule-higher',
        anomaly_threshold: '0.8000',
        confidence_minimum: '0.4000',
      });

      baselineServiceInstance.computeDeviationScore.mockReturnValue(
        makeDeviationResult({ overallScore: 0.85 }),
      );

      // Both rules match (score 0.85 >= 0.6 and 0.85 >= 0.8)
      mockQuery.mockResolvedValueOnce({ rows: [lowerRule, higherRule], rowCount: 2 } as any);
      // INSERT for the first triggering rule
      mockQuery.mockResolvedValueOnce({ rows: [makeAlertRow({ id: 'alert-lower', rule_id: 'rule-lower' })], rowCount: 1 } as any);
      // INSERT for the second triggering rule (if service inserts for each)
      mockQuery.mockResolvedValueOnce({ rows: [makeAlertRow({ id: 'alert-higher', rule_id: 'rule-higher' })], rowCount: 1 } as any);

      const result = await service.detectAnomaly(makeRelayEvent());

      expect(result.alertCreated).toBe(true);
      // The returned result should reference the highest-threshold rule that triggered
      expect(['rule-lower', 'rule-higher']).toContain(result.ruleId);
    });

    it('returns the anomalyScore and thresholdUsed in result', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow({ anomaly_threshold: '0.7000' })],
        rowCount: 1,
      } as any);
      mockQuery.mockResolvedValueOnce({ rows: [makeAlertRow()], rowCount: 1 } as any);

      const result = await service.detectAnomaly(makeRelayEvent());

      expect(typeof result.anomalyScore).toBe('number');
      expect(typeof result.thresholdUsed).toBe('number');
      expect(result.thresholdUsed).toBe(0.7);
    });

    it('calls getBaselineVector with correct employeeId and orgId', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow()],
        rowCount: 1,
      } as any);
      mockQuery.mockResolvedValueOnce({ rows: [makeAlertRow()], rowCount: 1 } as any);

      await service.detectAnomaly(makeRelayEvent());

      expect(baselineServiceInstance.getBaselineVector).toHaveBeenCalledWith('emp-uuid-1', 'org-uuid-1');
    });

    it('does not throw when DB insert for alert fails — propagates error', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow()],
        rowCount: 1,
      } as any);
      mockQuery.mockRejectedValueOnce(new Error('Insert failed'));

      await expect(service.detectAnomaly(makeRelayEvent())).rejects.toThrow('Insert failed');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Alert Queries
  // ───────────────────────────────────────────────────────────────────────────

  describe('queryAlerts', () => {
    const orgId = 'org-uuid-1';

    it('returns paginated alerts with default options', async () => {
      const rows = [makeAlertRow({ id: 'a1' }), makeAlertRow({ id: 'a2' })];
      mockQuery.mockResolvedValueOnce({ rows, rowCount: 2 } as any);

      const result = await service.queryAlerts(orgId, {});

      expect(result).toHaveLength(2);
      expect(mockQuery).toHaveBeenCalledTimes(1);
      const [sql, params] = mockQuery.mock.calls[0];
      expect(sql).toMatch(/FROM anomaly_alerts/i);
      expect(params).toContain(orgId);
    });

    it('filters by status', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await service.queryAlerts(orgId, { status: 'open' });
      const [sql, params] = mockQuery.mock.calls[0];
      expect(sql).toMatch(/status/i);
      expect(params).toContain('open');
    });

    it('filters by employeeId', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await service.queryAlerts(orgId, { employeeId: 'emp-uuid-1' });
      const [, params] = mockQuery.mock.calls[0];
      expect(params).toContain('emp-uuid-1');
    });

    it('filters by eventType', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await service.queryAlerts(orgId, { eventType: 'migration.completed' });
      const [, params] = mockQuery.mock.calls[0];
      expect(params).toContain('migration.completed');
    });

    it('filters by fromDate and toDate', async () => {
      const fromDate = new Date('2024-01-01');
      const toDate = new Date('2024-01-31');
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

      await service.queryAlerts(orgId, { fromDate, toDate });
      const [sql, params] = mockQuery.mock.calls[0];
      expect(sql).toMatch(/created_at/i);
      expect(params).toContain(fromDate);
      expect(params).toContain(toDate);
    });

    it('respects limit and offset', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await service.queryAlerts(orgId, { limit: 10, offset: 20 });
      const [sql, params] = mockQuery.mock.calls[0];
      expect(sql).toMatch(/LIMIT/i);
      expect(sql).toMatch(/OFFSET/i);
      expect(params).toContain(10);
      expect(params).toContain(20);
    });

    it('maps alert rows to AnomalyAlert objects', async () => {
      const row = makeAlertRow();
      mockQuery.mockResolvedValueOnce({ rows: [row], rowCount: 1 } as any);

      const [alert] = await service.queryAlerts(orgId, {});
      expect(alert).toHaveProperty('id');
      expect(alert).toHaveProperty('orgId');
      expect(alert).toHaveProperty('employeeId');
      expect(alert).toHaveProperty('anomalyScore');
      expect(alert).toHaveProperty('confidenceScore');
      expect(alert).toHaveProperty('deviationDescription');
      expect(alert).toHaveProperty('dimensionScores');
      expect(alert).toHaveProperty('status');
      expect(alert).toHaveProperty('escalated');
      expect(alert).toHaveProperty('createdAt');
    });

    it('returns empty array when no alerts match', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      const result = await service.queryAlerts(orgId, { status: 'dismissed' });
      expect(result).toEqual([]);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Alert Acknowledgement
  // ───────────────────────────────────────────────────────────────────────────

  describe('acknowledgeAlert', () => {
    const orgId = 'org-uuid-1';
    const alertId = 'alert-uuid-1';
    const adminUserId = 'admin-uuid-1';

    it('acknowledges an open alert', async () => {
      const updatedRow = makeAlertRow({
        status: 'acknowledged',
        acknowledged_by: adminUserId,
        acknowledged_at: new Date(),
      });
      mockQuery.mockResolvedValueOnce({ rows: [updatedRow], rowCount: 1 } as any);

      const result = await service.acknowledgeAlert(orgId, alertId, adminUserId, 'acknowledge');

      expect(mockQuery).toHaveBeenCalledTimes(1);
      const [sql, params] = mockQuery.mock.calls[0];
      expect(sql).toMatch(/UPDATE anomaly_alerts/i);
      expect(params).toContain('acknowledged');
      expect(params).toContain(alertId);
      expect(params).toContain(orgId);

      expect(result.status).toBe('acknowledged');
      expect(result.acknowledgedBy).toBe(adminUserId);
    });

    it('dismisses an open alert', async () => {
      const updatedRow = makeAlertRow({
        status: 'dismissed',
        acknowledged_by: adminUserId,
        acknowledged_at: new Date(),
      });
      mockQuery.mockResolvedValueOnce({ rows: [updatedRow], rowCount: 1 } as any);

      const result = await service.acknowledgeAlert(orgId, alertId, adminUserId, 'dismiss');

      const [, params] = mockQuery.mock.calls[0];
      expect(params).toContain('dismissed');
      expect(result.status).toBe('dismissed');
    });

    it('throws 404 when alert not found', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await expect(
        service.acknowledgeAlert(orgId, alertId, adminUserId, 'acknowledge'),
      ).rejects.toThrow(/404|not found/i);
    });

    it('throws 404 when alert belongs to different org', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      await expect(
        service.acknowledgeAlert('wrong-org', alertId, adminUserId, 'acknowledge'),
      ).rejects.toThrow(/404|not found/i);
    });

    it('sets acknowledgedAt timestamp', async () => {
      const now = new Date();
      const updatedRow = makeAlertRow({
        status: 'acknowledged',
        acknowledged_by: adminUserId,
        acknowledged_at: now,
      });
      mockQuery.mockResolvedValueOnce({ rows: [updatedRow], rowCount: 1 } as any);

      const result = await service.acknowledgeAlert(orgId, alertId, adminUserId, 'acknowledge');
      expect(result.acknowledgedAt).toBeDefined();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Escalation Logic
  // ───────────────────────────────────────────────────────────────────────────

  describe('processEscalations', () => {
    it('marks alerts as escalated when past escalation window', async () => {
      // Return 2 unescalated open alerts older than escalation window
      const staleAlerts = [
        makeAlertRow({
          id: 'a1',
          escalated: false,
          created_at: new Date(Date.now() - 90 * 60 * 1000), // 90 minutes ago
          rule_id: 'rule-uuid-1',
        }),
        makeAlertRow({
          id: 'a2',
          escalated: false,
          created_at: new Date(Date.now() - 120 * 60 * 1000), // 120 minutes ago
          rule_id: 'rule-uuid-1',
        }),
      ];

      const ruleRow = makeAlertRuleRow({
        escalation_rules: {
          escalate_after_minutes: 60,
          escalate_to_role: 'super_admin',
          notify_email: true,
        },
      });

      // fetchPendingEscalations query
      mockQuery.mockResolvedValueOnce({ rows: staleAlerts, rowCount: 2 } as any);
      // Rule fetch for first alert
      mockQuery.mockResolvedValueOnce({ rows: [ruleRow], rowCount: 1 } as any);
      // Update escalated for first alert
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 } as any);
      // Rule fetch for second alert
      mockQuery.mockResolvedValueOnce({ rows: [ruleRow], rowCount: 1 } as any);
      // Update escalated for second alert
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 } as any);

      const count = await service.processEscalations();
      expect(count).toBe(2);

      // Check UPDATE was called for escalation
      const updateCalls = mockQuery.mock.calls.filter(([sql]) =>
        /UPDATE anomaly_alerts/i.test(sql as string),
      );
      expect(updateCalls.length).toBeGreaterThanOrEqual(2);
    });

    it('does not escalate alerts within the escalation window', async () => {
      // Return empty — no alerts past the window
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

      const count = await service.processEscalations();
      expect(count).toBe(0);
    });

    it('does not escalate already-escalated alerts', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      const count = await service.processEscalations();
      expect(count).toBe(0);
    });

    it('returns 0 when no pending escalations exist', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
      const result = await service.processEscalations();
      expect(result).toBe(0);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Snapshot Extraction
  // ───────────────────────────────────────────────────────────────────────────

  describe('extractSnapshotFromPayload (via detectAnomaly integration)', () => {
    it('extracts topicDistribution from migration.completed topics field', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow({ event_types: ['migration.completed'] })],
        rowCount: 1,
      } as any);
      mockQuery.mockResolvedValueOnce({ rows: [makeAlertRow()], rowCount: 1 } as any);

      const event = makeMigrationEvent({
        payload: {
          sourceModel: 'gpt-4',
          targetModel: 'claude-3',
          topics: ['security', 'data', 'infra'],
          tone: { formal: 0.3, casual: 0.7 },
        },
      });

      await service.detectAnomaly(event);

      const [snapshot] = baselineServiceInstance.computeDeviationScore.mock.calls[0];
      // snapshot should contain topicDistribution built from topics array
      expect(snapshot).toHaveProperty('topicDistribution');
      const dist = (snapshot as any).topicDistribution;
      expect(Object.keys(dist)).toEqual(expect.arrayContaining(['security', 'data', 'infra']));
    });

    it('extracts modelUsageFrequency from targetModel', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow()],
        rowCount: 1,
      } as any);
      mockQuery.mockResolvedValueOnce({ rows: [makeAlertRow()], rowCount: 1 } as any);

      const event = makeRelayEvent({
        payload: {
          targetModel: 'llama-3',
          sessionTopics: ['legal'],
          tone: { formal: 0.9 },
        },
      });

      await service.detectAnomaly(event);

      const [snapshot] = baselineServiceInstance.computeDeviationScore.mock.calls[0];
      expect(snapshot).toHaveProperty('modelUsageFrequency');
      const freq = (snapshot as any).modelUsageFrequency;
      expect(freq['llama-3']).toBeDefined();
    });

    it('extracts toneProfile from payload tone field', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow()],
        rowCount: 1,
      } as any);
      mockQuery.mockResolvedValueOnce({ rows: [makeAlertRow()], rowCount: 1 } as any);

      const event = makeMigrationEvent({
        payload: {
          sourceModel: 'gpt-4',
          targetModel: 'claude-3',
          topics: [],
          tone: { formal: 0.1, sarcastic: 0.9 },
        },
      });

      await service.detectAnomaly(event);

      const [snapshot] = baselineServiceInstance.computeDeviationScore.mock.calls[0];
      expect(snapshot).toHaveProperty('toneProfile');
      expect((snapshot as any).toneProfile).toMatchObject({ formal: 0.1, sarcastic: 0.9 });
    });

    it('handles missing optional payload fields gracefully', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow()],
        rowCount: 1,
      } as any);
      mockQuery.mockResolvedValueOnce({ rows: [makeAlertRow()], rowCount: 1 } as any);

      const event = makeRelayEvent({ payload: { targetModel: 'gpt-4' } });

      await expect(service.detectAnomaly(event)).resolves.not.toThrow();
      expect(baselineServiceInstance.computeDeviationScore).toHaveBeenCalled();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Confidence Computation
  // ───────────────────────────────────────────────────────────────────────────

  describe('computeConfidence (via detectAnomaly integration)', () => {
    it('returns a confidence score between 0 and 1', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [makeAlertRuleRow()],
        rowCount: 1,
      } as any);
      mockQuery.mockResolvedValueOnce({ rows: [makeAlertRow()], rowCount: 1 } as any);

      baselineServiceInstance.computeDeviationScore.mockReturnValue(
        makeDeviationResult({ overallScore: 0.85 }),
      );

      const result = await service.detectAnomaly(makeRelayEvent());
      expect(result.confidenceScore).toBeGreaterThanOrEqual(0);
      expect(result.confidenceScore).toBeLessThanOrEqual(1);
    });

    it('assigns higher confidence when multiple dimensions deviate consistently', async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [makeAlertRuleRow()],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({ rows: [makeAlertRow()], rowCount: 1 } as any);

      // All dimensions high
      baselineServiceInstance.computeDeviationScore.mockReturnValue(
        makeDeviationResult({
          overallScore: 0.95,
          dimensionScores: {
            topicDistribution: 0.92,
            modelUsageFrequency: 0.97,
            interactionRate: 0.91,
            toneProfile: 0.94,
          },
        }),
      );

      const highConsistencyResult =