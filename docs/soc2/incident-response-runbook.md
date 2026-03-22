# Incident Response Runbook
**Document ID:** SOC2-IRP-001  
**Version:** 1.0  
**Classification:** Internal — Confidential  
**Owner:** Security Team  
**Last Updated:** 2025-01-01  
**Review Cycle:** Quarterly  

---

## Table of Contents

1. [Purpose and Scope](#1-purpose-and-scope)
2. [Roles and Responsibilities](#2-roles-and-responsibilities)
3. [Incident Classification](#3-incident-classification)
4. [Incident Response Phases](#4-incident-response-phases)
   - 4.1 [Phase 1: Preparation](#41-phase-1-preparation)
   - 4.2 [Phase 2: Detection and Analysis](#42-phase-2-detection-and-analysis)
   - 4.3 [Phase 3: Containment](#43-phase-3-containment)
   - 4.4 [Phase 4: Eradication](#44-phase-4-eradication)
   - 4.5 [Phase 5: Recovery](#45-phase-5-recovery)
   - 4.6 [Phase 6: Post-Incident Activity (Post-Mortem)](#46-phase-6-post-incident-activity-post-mortem)
5. [Specific Incident Playbooks](#5-specific-incident-playbooks)
   - 5.1 [Data Breach / Unauthorized Data Access](#51-data-breach--unauthorized-data-access)
   - 5.2 [Compromised User Credentials / Account Takeover](#52-compromised-user-credentials--account-takeover)
   - 5.3 [API Abuse / DDoS Attack](#53-api-abuse--ddos-attack)
   - 5.4 [Ransomware / Malware Detection](#54-ransomware--malware-detection)
   - 5.5 [Insider Threat](#55-insider-threat)
   - 5.6 [Third-Party / Supply Chain Compromise](#56-third-party--supply-chain-compromise)
   - 5.7 [Encryption Key Compromise](#57-encryption-key-compromise)
   - 5.8 [Database Exfiltration](#58-database-exfiltration)
6. [Communication Templates](#6-communication-templates)
7. [Evidence Collection and Chain of Custody](#7-evidence-collection-and-chain-of-custody)
8. [Regulatory Notification Requirements](#8-regulatory-notification-requirements)
9. [Tools and Resources](#9-tools-and-resources)
10. [Runbook Maintenance](#10-runbook-maintenance)
11. [Appendix A: Incident Severity Decision Tree](#appendix-a-incident-severity-decision-tree)
12. [Appendix B: Contact Directory](#appendix-b-contact-directory)
13. [Appendix C: Audit Log Query Reference](#appendix-c-audit-log-query-reference)

---

## 1. Purpose and Scope

### 1.1 Purpose

This runbook provides step-by-step procedures for detecting, responding to, containing, eradicating, and recovering from security incidents affecting the **Continuum** platform. It is designed to minimize the impact of security incidents on users, data integrity, and business continuity while ensuring compliance with SOC 2 Type I/II requirements.

This document operationalizes the Continuum Incident Response Policy and must be followed by all personnel involved in security incident response.

### 1.2 Scope

This runbook applies to:

- All production systems hosting the Continuum platform (API servers, databases, authentication services)
- All data processed by the platform, including LMEF profiles, persona data, user PII, and audit logs
- All personnel with access to production systems (engineering, DevOps, security, support)
- Third-party integrations and connected model providers
- Cloud infrastructure (hosting, storage, networking)

### 1.3 Objectives

- **Detect** security incidents rapidly through monitoring, alerting, and user reports
- **Contain** incidents to prevent spread and limit damage
- **Eradicate** the root cause completely before returning to normal operations
- **Recover** affected systems and data in a controlled, verified manner
- **Learn** from every incident through structured post-mortem processes
- **Notify** affected parties and regulators within required timeframes

### 1.4 Relationship to SOC 2 Controls

This runbook satisfies the following SOC 2 Trust Services Criteria:

| Criteria | Description |
|----------|-------------|
| CC7.3 | Evaluates security events to determine if they are incidents |
| CC7.4 | Responds to identified security incidents |
| CC7.5 | Identifies, develops, and implements activities to recover from incidents |
| CC9.1 | Identifies, selects, and develops risk mitigation activities |
| A1.3 | Recovery plan tested and updated post-incident |

---

## 2. Roles and Responsibilities

### 2.1 Incident Response Team (IRT) Structure

```
┌─────────────────────────────────────────────────────────────────┐
│                    INCIDENT COMMAND STRUCTURE                    │
├─────────────────────────────────────────────────────────────────┤
│  Incident Commander (IC)                                        │
│    └── Overall coordination, stakeholder communication          │
├─────────────────────────────────────────────────────────────────┤
│  Security Lead                         Technical Lead           │
│    └── Threat analysis                   └── System isolation   │
│    └── Evidence collection               └── Patch/remediation  │
│    └── Attack vector identification      └── Recovery ops       │
├─────────────────────────────────────────────────────────────────┤
│  Communications Officer                Legal/Compliance Officer │
│    └── Internal notifications           └── Regulatory filings  │
│    └── External/user notifications      └── Evidence custody    │
│    └── Press/PR coordination            └── Legal hold          │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Role Definitions

#### Incident Commander (IC)
- **Primary:** Head of Engineering or designated Security Lead
- **Backup:** CTO or VP Engineering
- **Responsibilities:**
  - Declare and classify incidents
  - Activate the IRT
  - Ensure coordination across all response teams
  - Make go/no-go decisions for containment actions
  - Approve all external communications
  - Conduct final sign-off on post-mortem reports

#### Security Lead
- **Primary:** Security Engineer / CISO
- **Responsibilities:**
  - Lead forensic investigation
  - Identify attack vectors and indicators of compromise (IOCs)
  - Preserve and document evidence
  - Determine scope of breach
  - Recommend containment and eradication strategies
  - Interface with external security vendors if needed

#### Technical Lead
- **Primary:** Senior Backend Engineer / Lead DevOps Engineer
- **Responsibilities:**
  - Execute containment actions (network isolation, service suspension)
  - Perform system forensics and log analysis
  - Implement patches and configuration changes
  - Coordinate database recovery
  - Validate system integrity during recovery
  - Execute rollback procedures if needed

#### Communications Officer
- **Primary:** Product Manager or Operations Lead
- **Responsibilities:**
  - Draft and send internal incident notifications
  - Draft and send user-facing notifications (in coordination with Legal)
  - Maintain incident timeline documentation
  - Manage press/media inquiries
  - Post status page updates

#### Legal/Compliance Officer
- **Primary:** Legal Counsel or Compliance Manager
- **Responsibilities:**
  - Advise on notification obligations (GDPR, CCPA, HIPAA if applicable)
  - Oversee chain of custody for forensic evidence
  - Issue legal hold notices
  - File regulatory notifications within required timeframes
  - Coordinate with cyber insurance provider

### 2.3 On-Call Escalation Path

```
Alert Triggered
     │
     ▼
On-Call Engineer (Tier 1)
     │ If cannot resolve in 15 min or SEV1/SEV2
     ▼
Security Lead + Technical Lead (Tier 2)
     │ If data breach confirmed or SEV1
     ▼
Incident Commander (Tier 3)
     │ If regulatory notification required or public disclosure needed
     ▼
Legal/Compliance + Executive Team (Tier 4)
```

---

## 3. Incident Classification

### 3.1 Severity Levels

| Severity | Label | Description | Response SLA | Examples |
|----------|-------|-------------|--------------|---------|
| **SEV1** | Critical | Active breach, confirmed data exfiltration, complete service outage | Immediate (< 15 min) | Database dump exfiltrated, ransomware active, authentication bypass in production |
| **SEV2** | High | Suspected breach, significant service degradation, unauthorized access confirmed | < 1 hour | Compromised admin account, API keys exposed in public repo, significant DDoS |
| **SEV3** | Medium | Potential security issue, limited impact, no confirmed breach | < 4 hours | Suspicious login patterns, failed brute-force attempts, minor configuration drift |
| **SEV4** | Low | Informational, no immediate risk, single-user impact | < 24 hours | Single user reports account anomaly, outdated dependency with no known exploit |

### 3.2 Incident Categories

| Category | Code | Description |
|----------|------|-------------|
| Data Breach | DB | Unauthorized access to or exfiltration of user data |
| Account Compromise | AC | Unauthorized access to user or admin accounts |
| Service Disruption | SD | DDoS, outages caused by security events |
| Malware/Ransomware | MW | Malicious software detected on systems |
| Insider Threat | IT | Malicious or negligent actions by internal personnel |
| Supply Chain | SC | Compromise via third-party dependency or vendor |
| Encryption Failure | EF | Failure of encryption controls protecting PII |
| Privilege Escalation | PE | Unauthorized elevation of access privileges |
| Configuration Exposure | CE | Secrets, keys, or credentials accidentally exposed |

### 3.3 Severity Determination Checklist

Answer these questions to determine severity:

```
[ ] Is there confirmed evidence of data exfiltration?           → YES = SEV1
[ ] Are encryption keys or master secrets compromised?          → YES = SEV1
[ ] Is production service completely unavailable?               → YES = SEV1
[ ] Is there an active, ongoing attack in progress?             → YES = SEV1
[ ] Has an admin/privileged account been compromised?           → YES = SEV2
[ ] Is PII accessible to unauthorized parties?                  → YES = SEV2
[ ] Is service significantly degraded (>50% capacity)?          → YES = SEV2
[ ] Are there suspicious patterns indicating active probing?    → YES = SEV3
[ ] Has a single non-privileged user account been compromised?  → YES = SEV3
[ ] Is there a known-vulnerable dependency in production?       → YES = SEV3/SEV4
```

---

## 4. Incident Response Phases

### 4.1 Phase 1: Preparation

Preparation activities are ongoing and must be maintained between incidents.

#### 4.1.1 Pre-Incident Checklist (Verify Monthly)

```
INFRASTRUCTURE READINESS
[ ] Monitoring and alerting systems operational (check alerts firing correctly)
[ ] Centralized logging pipeline active and ingesting from all services
[ ] Log retention verified (minimum 365 days — run soc2-audit-log-retention-check.ts)
[ ] Backup systems tested and recovery time objectives (RTOs) validated
[ ] Access review completed within last 90 days (run soc2-access-review.ts)
[ ] Encryption verification completed within last 90 days (run soc2-encryption-verify.ts)

TEAM READINESS
[ ] IRT contact directory up to date (see Appendix B)
[ ] On-call rotation schedule published and staffed
[ ] All IRT members have reviewed and acknowledged this runbook
[ ] Tabletop exercise conducted within last 6 months
[ ] Secure communication channel configured (Signal group, encrypted Slack channel)

TOOLING READINESS
[ ] Database backup verified restorable (test restore to staging monthly)
[ ] Forensic investigation tools available (see Section 9)
[ ] Network traffic capture capability confirmed
[ ] Ability to revoke all JWT tokens for a user confirmed
[ ] Ability to rotate all secrets/API keys confirmed
[ ] Status page update access confirmed for Communications Officer
```

#### 4.1.2 Alert Thresholds (Configure in Monitoring System)

The following alert conditions should be configured and actively monitored:

| Alert | Threshold | Severity Suggestion |
|-------|-----------|---------------------|
| Failed login attempts | >10 per user per 5 min | SEV3 |
| Failed login attempts (global) | >500 per 5 min | SEV2 |
| New admin account created | Any | SEV3 (review) |
| Bulk data query (>1000 rows) | Any single request | SEV2 |
| JWT token volume spike | >5x baseline per user | SEV2 |
| Audit log write failures | Any | SEV2 |
| Database connection from new IP | Any non-whitelisted IP | SEV2 |
| Secret/credential in application logs | Pattern match | SEV1 |
| Encryption key access outside normal hours | Any | SEV2 |
| API error rate spike | >10x baseline | SEV3 |
| Repeated access to `/admin` endpoints | >20/min from single IP | SEV2 |

---

### 4.2 Phase 2: Detection and Analysis

#### 4.2.1 Detection Sources

Incidents may be detected through:

- **Automated alerts** from monitoring/SIEM system
- **User reports** via support channels or security disclosure email
- **Internal discovery** by engineering or operations team
- **Third-party notification** (cloud provider, security researcher, law enforcement)
- **Audit log review** during access reviews or routine checks
- **SOC 2 audit process** revealing anomalies

#### 4.2.2 Initial Triage Steps (First 15 Minutes)

**Immediately upon receiving an alert or report:**

```
STEP 1: Document the initial report
─────────────────────────────────
[ ] Record timestamp (UTC) of report receipt
[ ] Record source of detection (alert name, reporter identity, etc.)
[ ] Capture raw alert data or verbatim report text
[ ] Assign preliminary incident ID: INC-YYYYMMDD-NNN (e.g., INC-20250115-001)
[ ] Open incident tracking ticket

STEP 2: Notify on-call and IRT
──────────────────────────────
[ ] Page Tier 1 on-call engineer
[ ] If SEV1 or SEV2: immediately escalate to Security Lead + Technical Lead
[ ] If SEV1: page Incident Commander
[ ] All notifications via secure channel

STEP 3: Assess impact scope (do NOT remediate yet — preserve evidence)
───────────────────────────────────────────────────────────────────────
[ ] Query audit_log for events in past 24 hours related to affected resource
[ ] Identify affected user accounts (see Appendix C: Query Reference)
[ ] Identify affected services/endpoints
[ ] Determine approximate start time of incident
[ ] Check if attack is ongoing or historical
[ ] Screenshot / export relevant logs IMMEDIATELY (before any changes)

STEP 4: Classify severity
─────────────────────────
[ ] Use checklist in Section 3.3 to assign SEV level
[ ] Document rationale for classification
[ ] Notify Incident Commander of classification

STEP 5: Confirm incident (vs. false positive)
──────────────────────────────────────────────
[ ] Cross-reference at least 2 independent data sources
[ ] Verify alert is not due to known maintenance or expected behavior
[ ] If false positive: document, close ticket, tune alert threshold
[ ] If confirmed: proceed to Phase 3 (Containment)
```

#### 4.2.3 Analysis: Key Questions to Answer

Before proceeding to containment, attempt to answer:

1. **What happened?** Describe the attack or anomaly in plain language.
2. **When did it start?** Determine the earliest timestamp of malicious activity.
3. **What was accessed?** List all data tables, files, or services touched.
4. **How did it happen?** Identify the attack vector (e.g., stolen credential, SQL injection, misconfigured endpoint).
5. **Who is responsible?** Identify the source IP(s), user account(s), or external actor.
6. **What is the blast radius?** How many users and what categories of data are affected?
7. **Is the attack ongoing?** Is the threat actor still active in the system?

#### 4.2.4 Log Sources for Analysis

| Source | Location | Query Method |
|--------|----------|--------------|
| Application audit log | `audit_log` table (PostgreSQL) | See Appendix C |
| Authentication events | `audit_log` WHERE `action IN ('login', 'logout', 'token_refresh', 'login_failed')` | SQL |
| API access logs | Application server stdout / log aggregator | Log query tool |
| Database query logs | PostgreSQL `pg_log` / pgaudit extension | `psql` / log query tool |
| Infrastructure logs | Cloud provider console / CloudTrail equivalent | Cloud console |
| JWT token activity | `refresh_tokens` or `sessions` table (if exists) | SQL |

---

### 4.3 Phase 3: Containment

> **CRITICAL:** Take a snapshot/export of all relevant logs and system state BEFORE making any changes. Evidence preservation takes priority over speed of containment, except when active data exfiltration is ongoing.

#### 4.3.1 Short-Term Containment (Immediate — within 1 hour of confirmation)

**Goal:** Stop the bleeding. Prevent further unauthorized access or data loss.

```
OPTION A: Revoke specific user access (targeted compromise)
───────────────────────────────────────────────────────────
[ ] Identify all active sessions for compromised user(s)
[ ] Execute session revocation:
    UPDATE refresh_tokens SET revoked = true, revoked_at = NOW()
    WHERE user_id = '<user_id>' AND revoked = false;
[ ] Invalidate all JWT tokens for affected user(s)
[ ] Lock user account:
    UPDATE users SET account_locked = true, locked_at = NOW(),
    locked_reason = 'Security incident INC-YYYYMMDD-NNN'
    WHERE id = '<user_id>';
[ ] Notify affected user(s) via email (see Communication Templates)
[ ] Force password reset upon next login

OPTION B: Block attacking IP address(es)
─────────────────────────────────────────
[ ] Identify source IP(s) from logs
[ ] Add IP block at WAF / load balancer / firewall level
[ ] Monitor for attacker switching IPs
[ ] Document blocked IPs with timestamp and justification

OPTION C: Disable specific API endpoint(s) (if vulnerability is endpoint-specific)
────────────────────────────────────────────────────────────────────────────────────
[ ] Coordinate with Technical Lead to return 503 for affected endpoint
[ ] Deploy emergency feature flag / environment variable to disable route
[ ] Update status page: "Temporary maintenance on [feature]"
[ ] Monitor for workaround attempts via adjacent endpoints

OPTION D: Full service isolation (SEV1 only — last resort)
───────────────────────────────────────────────────────────
[ ] IC authorization required before executing this option
[ ] Take database snapshot/backup immediately before isolation
[ ] Block all inbound traffic at network level except from IRT team IPs
[ ] Suspend all worker processes and background jobs
[ ] Update status page: "Service temporarily unavailable — investigating"
[ ] Notify users via email that service is temporarily suspended
[ ] Preserve all disk images and memory if possible
```

#### 4.3.2 Evidence Preservation During Containment

```bash
# Export audit log for affected time window (example — adjust dates)
psql $DATABASE_URL -c "
  COPY (
    SELECT * FROM audit_log
    WHERE created_at >= '<incident_start_time>'
    ORDER BY created_at ASC
  ) TO '/tmp/incident_INC-YYYYMMDD-NNN_audit_log.csv' CSV HEADER;
"

# Export affected user records (redact PII where not needed for investigation)
psql $DATABASE_URL -c "
  COPY (
    SELECT id, email, created_at, last_login_at, mfa_enabled, account_locked
    FROM users
    WHERE id IN ('<user_id_1>', '<user_id_2>')
  ) TO '/tmp/incident_INC-YYYYMMDD-NNN_users.csv' CSV HEADER;
"

# Capture current database connection list
psql $DATABASE_URL -c "
  SELECT pid, usename, application_name, client_addr, state, query, query_start
  FROM pg_stat_activity
  WHERE state != 'idle';
" > /tmp/incident_INC-YYYYMMDD-NNN_db_connections.txt

# Export recent failed logins
psql $DATABASE_URL -c "
  COPY (
    SELECT * FROM audit_log
    WHERE action = 'login_failed'
    AND created_at >= NOW() - INTERVAL '48 hours'
    ORDER BY created_at DESC
  ) TO '/tmp/incident_INC-YYYYMMDD-NNN_failed_logins.csv' CSV HEADER;
"
```

All exported files must be:
1. Immediately transferred to secure, isolated storage (not on the compromised system)
2. Hashed with SHA-256 and hash values recorded in the incident ticket
3. Placed under chain of custody (see Section 7)

#### 4.3.3 Long-Term Containment (While Eradication is Underway)

- Deploy temporary mitigations (rate limiting, additional auth checks) to reduce risk
- Increase monitoring sensitivity on affected systems and user accounts
- Implement enhanced logging for affected endpoints
- Review all admin/privileged accounts and revoke unnecessary access
- Change all shared secrets and API keys as a precaution
- Consider deploying a temporary honeypot endpoint to track attacker behavior

---

### 4.4 Phase 4: Eradication

> **Do not proceed to Recovery until eradication is complete and verified.**

#### 4.4.1 Eradication Steps

```
STEP 1: Identify root cause
───────────────────────────
[ ] Document the specific vulnerability, misconfiguration, or credential failure
[ ] Identify all attack vectors used (there may be multiple)
[ ] Determine if the vulnerability is in application code, configuration, or infrastructure
[ ] Search for similar vulnerabilities in adjacent code/config (don't fix only what you found)

STEP 2: Remove attacker persistence mechanisms
───────────────────────────────────────────────
[ ] Revoke all attacker-created sessions, tokens, API keys, and accounts
[ ] Scan for any backdoor accounts created during the incident:
    SELECT * FROM users WHERE created_at >= '<incident_start_time>';
[ ] Check for unauthorized changes to user roles/permissions:
    SELECT * FROM audit_log WHERE action LIKE '%role%' OR action LIKE '%permission%'
    AND created_at >= '<incident_start_time>';
[ ] Verify no unauthorized OAuth2 client registrations
[ ] Check for unauthorized connected_models entries:
    SELECT * FROM connected_models WHERE created_at >= '<incident_start_time>';
[ ] Verify no unauthorized webhook endpoints or API subscriptions

STEP 3: Patch the vulnerability
────────────────────────────────
[ ] Develop fix in isolated branch (do NOT commit directly to main)
[ ] Code review by at least 2 engineers (not involved in the incident)
[ ] Deploy to staging environment first
[ ] Run full integration test suite
[ ] Security lead reviews patch for completeness
[ ] IC approves production deployment

STEP 4: Rotate all compromised credentials
───────────────────────────────────────────
[ ] Rotate JWT signing secret (requires re-authentication for all users)
[ ] Rotate database passwords
[ ] Rotate all third-party API keys (AI model providers, OAuth clients)
[ ] Rotate encryption keys if compromised (follow Key Rotation Playbook 5.7)
[ ] Update all environment variables / secrets manager entries
[ ] Verify new secrets are not logged or exposed in application output

STEP 5: Scan for indicators of compromise (IOCs)
─────────────────────────────────────────────────
[ ] Search all audit_log entries for attacker's user IDs and IPs across full history
[ ] Check if attacker accessed any data before the detected start time
[ ] Verify no data was exfiltrated to external endpoints (check outbound traffic logs)
[ ] Confirm no lateral movement to adjacent systems

STEP 6: Verify eradication
──────────────────────────
[ ] Security Lead confirms vulnerability is patched
[ ] Technical Lead confirms attacker access paths are closed
[ ] Run soc2-access-review.ts to verify no suspicious accounts remain
[ ] Run soc2-encryption-verify.ts to confirm encryption integrity
[ ] IC signs off on eradication complete
```

---

### 4.5 Phase 5: Recovery

> **Recovery must be methodical. Do not rush back to normal operations.**

#### 4.5.1 Recovery Prerequisites

Before restoring normal service:

```
[ ] Eradication sign-off received from IC
[ ] All compromised credentials rotated
[ ] Patch deployed and verified in staging
[ ] Enhanced monitoring in place for previously affected systems
[ ] Backup integrity verified (confirm backups predate the incident)
[ ] Data integrity check completed (no corruption or unauthorized modifications)
[ ] Legal/Compliance cleared recovery (no active legal hold requiring system freeze)
```

#### 4.5.2 Phased Recovery Procedure

**Phase 5a: Data Integrity Verification**

```sql
-- Verify audit log integrity (no gaps during incident window)
SELECT
  DATE(created_at) AS log_date,
  COUNT(*) AS entry_count
FROM audit_log
WHERE created_at >= '<recovery_start>'::timestamp - INTERVAL '7 days'
GROUP BY DATE(created_at)
ORDER BY log_date;

-- Check for unauthorized data modifications during incident window
SELECT
  table_name,
  COUNT(*) AS modifications
FROM audit_log
WHERE created_at BETWEEN '<incident_start>' AND '<containment_time>'
  AND action IN ('UPDATE', 'DELETE', 'INSERT')
GROUP BY table_name
ORDER BY modifications DESC;

-- Verify LMEF profile integrity (check for unauthorized access/modification)
SELECT
  lp.user_id,
  COUNT(*) AS version_count,
  MAX(pv.created_at) AS latest_version
FROM lmef_profiles lp
JOIN profile_versions pv ON pv.profile_id = lp.id
WHERE lp.user_id IN (/* affected user IDs */)
GROUP BY lp.user_id;
```

**Phase 5b: Service Restoration (Gradual)**

```
STAGE 1: Internal access only (IRT team IPs)
─────────────────────────────────────────────
[ ] Open service to IRT team IPs only
[ ] Run smoke tests against all critical endpoints
[ ] Verify authentication flows (login, token refresh, logout)
[ ] Verify encryption is functioning correctly
[ ] Monitor for 30 minutes — any anomalies restart from Phase 3
[ ] Document: Stage 1 Start Time, Duration, Findings

STAGE 2: Limited user access (5% traffic canary)
──────────────────────────────────────────────────
[ ] Enable service for 5% of user traffic
[ ] Monitor error rates, authentication failures, anomalous queries
[ ] Run automated security regression test suite
[ ] Monitor for 1 hour — any anomalies revert to Stage 1
[ ] Document: Stage 2 Start Time, Traffic Percentage, Findings

STAGE 3: Full restoration
──────────────────────────
[ ] IC approves full restoration
[ ] Remove all traffic restrictions
[ ] Update status page: "All systems operational"
[ ] Send user notification (if service was visibly disrupted)
[ ] Maintain enhanced monitoring for 72 hours post-restoration
[ ] Document: Full Restoration Time
```

**Phase 5c: Post-Recovery Verification**

```
[ ] Run soc2-access-review.ts — verify no suspicious accounts
[ ] Run soc2-audit-log-retention-check.ts — verify logs are intact
[ ] Run soc2-encryption-verify.ts — verify encryption is intact
[ ] Verify all affected users have been notified
[ ] Confirm all regulatory notifications have been filed (if required)
[ ] IC confirms incident is contained and system is stable
[ ] Schedule post-mortem meeting within 5 business days
```

---

### 4.6 Phase 6: Post-Incident Activity (Post-Mortem)

#### 4.6.1 Post-Mortem Requirements

- **Timeline:** Post-mortem must be completed within **5 business days** of incident resolution
- **Attendance:** IC, Security Lead, Technical Lead, and relevant engineers
- **Format:** Blameless — focus on systems and processes, not individuals
- **Output:** Written post-mortem report stored in `docs/soc2/post-mortems/`

#### 4.6.2 Post-Mortem Report Structure

```markdown
# Post-Mortem Report: [INCIDENT ID]

## Incident Summary
- **Incident ID:** INC-YYYYMMDD-NNN
- **Severity:** SEV[1-4]
- **Category:** [Category code from Section 3.2]
- **Duration:** [Start time] → [Resolution time] (total: X hours Y minutes)
- **Impact:** [Number of affected users, data categories exposed, service downtime]
- **Detection Method:** [How the incident was discovered]
- **Authored By:** [Name(s)]
- **Review Date:** [Date]

## Timeline (UTC)

| Time (UTC) | Event |
|------------|-------|
| HH:MM | Incident start (estimated) |
| HH:MM | Alert triggered / Report received |
| HH:MM | IRT assembled |
| HH:MM | Severity classified as SEV[N] |
| HH:MM | Containment action(s) initiated |
| HH:MM | Containment confirmed |
| HH:MM | Eradication complete |
| HH:MM | Recovery initiated |
| HH:MM | Full service restoration |
| HH:MM | Post-mortem completed |

## Root Cause Analysis

### What Happened
[Detailed technical description of the incident]

### Root Cause
[The fundamental cause — be specific about the vulnerability, misconfiguration, 
or process failure]

### Contributing Factors
- [Factor 1]
- [Factor 2]

## Impact Assessment

### Users Affected
- Total users affected: [N]
- Data categories exposed: [list PII categories]
- Regulatory implications: [GDPR, CCPA, etc.]

### Data Assessment
- Data exfiltrated: [Yes/No/Unknown]
- Data modified: [Yes/No]
- Data destroyed: [Yes/No]

## What Went Well
- [List of things that worked correctly in the response]

## What Could Be Improved
- [List of gaps, delays, or failures in the response process]

## Action Items

| Action | Owner | Due Date | Status |
|--------|-------|----------|--------|
| [Specific action to prevent recurrence] | [Name] | [Date] | Open |
| [Process improvement] | [Name] | [Date] | Open |
| [Monitoring improvement] | [Name] | [Date] | Open |

## Lessons Learned
[Key takeaways applicable to future incidents or security posture improvements]

## Regulatory Notifications Filed
- [ ] GDPR notification (72-hour requirement)
- [ ] CCPA notification
- [ ] Other: [specify]
- [ ] N/A — No regulatory notification required

## Approvals
- Incident Commander: _________________ Date: _______
- Security Lead: _________________ Date: _______
- Legal/Compliance: _________________ Date: _______
```

#### 4.6.3 Action Item Tracking

All action items from post-mortems must be:
1. Entered into the engineering backlog within 48 hours
2. Assigned to a named owner with a due date
3. Reviewed in the next IRT sync meeting
4. Added to `docs/soc2/pentest-remediation-log.md` if security-related
5. Verified complete by Security Lead before closing

---

## 5. Specific Incident Playbooks

### 5.1 Data Breach / Unauthorized Data Access

**Trigger:** Confirmed or suspected unauthorized access to user PII, LMEF profiles, persona data, or other protected data.

#### Detection Indicators
- Bulk query in audit log (single query returning >100 rows of user PII)
- Database access from new or unrecognized IP address
- User reports seeing another user's data
- Anomalous spike in API calls to profile or user data endpoints
- Alert from cloud provider about unusual data egress

#### Response Steps

```
IMMEDIATE (0-15 min):
[ ] Execute log export (Appendix C, Query 1: Recent bulk data access)
[ ] Identify the querying user account and IP address
[ ] Determine which tables and rows were accessed
[ ] Revoke sessions for the accessing account immediately

CONTAINMENT (15-60 min):
[ ] Block source IP at WAF level
[ ] Lock all accounts that may have been used in the breach
[ ] If encryption keys may be compromised: initiate Playbook 5.7
[ ] Determine if exfiltration occurred (check network egress logs)
[ ] If ongoing: consider Option D (full service isolation) with IC approval

SCOPE ASSESSMENT:
[ ] Query: SELECT DISTINCT user_id FROM audit_log WHERE actor_id = '<attacker_id>'
    to determine all users whose data was accessed
[ ] Categorize accessed data: email, LMEF profile, persona data, etc.
[ ] Determine if data was read only or also modified

NOTIFICATION TIMELINE:
[ ] Affected users: within 72 hours of confirmed breach
[ ] GDPR DPA (if EU users affected): within 72 hours of awareness
[ ] CCPA (if CA users affected): expeditiously, before/as notification to users
[ ] Users: after regulatory notification, with full details of what was accessed

ERADICATION:
[ ] Patch the access vulnerability (SQL injection, broken auth, IDOR, etc.)
[ ] Verify all PII columns are properly encrypted (run soc2-encryption-verify.ts)
[ ] Rotate encryption keys if data was accessed in plaintext
[ ] Audit all other API endpoints for similar vulnerabilities (OWASP Top 10 sweep)
```

---

### 5.2 Compromised User Credentials / Account Takeover

**Trigger:** Evidence that a user's account has been accessed by an unauthorized party.

#### Detection Indicators
- Login from new geographic location or device for existing user
- User reports they did not initiate a login session they can see
- Multiple failed logins followed by successful login from different IP
- Sudden unusual API activity from a previously inactive account

#### Response Steps

```
IMMEDIATE:
[ ] Revoke ALL active sessions for the affected user account
[ ] Log the attacker's IP, user agent, and session details
[ ] Lock the affected account pending user verification
[ ] Notify the legitimate account owner immediately via out-of-band email

INVESTIGATION:
[ ] Determine attack vector:
    - Credential stuffing? (Check for login attempts across multiple accounts from same IP)
    - Phishing? (User-reported)
    - Brute force? (Check failed login count before success)
    - Session hijacking? (Valid session used from different IP/UA)
[ ] Check if attacker accessed or modified LMEF profile or persona data
[ ] Check if attacker changed account details (email, password)
[ ] Check if attacker connected any new OAuth clients or models

REMEDIATION:
[ ] Force password reset via verified email
[ ] Encourage user to enable MFA if not already active
[ ] If MFA was bypassed: escalate to SEV1, investigate MFA implementation
[ ] Restore any data the attacker may have modified (from profile_versions table)
[ ] If credentials were exposed in a third-party breach: notify user to change 
    password on all affected services

FOR LARGE-SCALE CREDENTIAL STUFFING:
[ ] Implement CAPTCHA or progressive delay on login endpoint
[ ] Enable IP-based rate limiting (max 10 attempts/5 min/IP)
[ ] Consider mandatory password reset for all users with common passwords
[ ] Block or challenge logins from Tor exit nodes and known proxy IPs
```

---

### 5.3 API Abuse / DDoS Attack

**Trigger:** Abnormal traffic volume causing service degradation or availability issues.

#### Detection Indicators
- API error rate significantly elevated (5xx errors spiking)
- Response times exceeding normal thresholds
- Single IP or small range of IPs generating disproportionate request volume
- Rate limit alerts firing continuously
- Cloud provider DDoS protection alert

#### Response Steps

```
IMMEDIATE CONTAINMENT:
[ ] Identify top offending IP addresses / ASNs
[ ] Block identified sources at WAF/CDN edge layer (not at application layer)
[ ] Enable aggressive rate limiting across all endpoints (e.g., 60 req/min/IP)
[ ] Enable CDN caching for all static responses to reduce origin load
[ ] Scale out application servers if auto-scaling is not triggered

ASSESSMENT:
[ ] Determine if this is volumetric DDoS, application-layer abuse, or credential stuffing
[ ] Check if the attack is targeting a specific endpoint (and if so, which one)
[ ] Determine if any data was accessed before protection was in place
[ ] Check if this is a distraction for a simultaneous data breach attempt

ESCALATION TO CLOUD PROVIDER:
[ ] Enable provider-level DDoS protection if not already active
[ ] Request cloud provider support for BGP blackholing if volumetric attack
[ ] Coordinate with CDN provider for enhanced scrubbing

RECOVERY:
[ ] Gradually remove IP blocks as attack subsides, monitoring for resurgence
[ ] Review rate limit thresholds and adjust as appropriate
[ ] Implement challenge-response (CAPTCHA) for suspicious traffic patterns
[ ] Post status page update explaining the disruption

PREVENTION:
[ ] Add missing rate limits to endpoints identified as vectors
[ ] Implement bot score / reputation scoring for requests
[ ] Enable geo-blocking if attack origin is geographically concentrated
[ ] Review API key authentication for public endpoints
```

---

### 5.4 Ransomware / Malware Detection

**Trigger:** Malicious software detected on a system hosting Continuum services.

#### Response Steps

```
IMMEDIATE — ISOLATE FIRST, INVESTIGATE SECOND:
[ ] IMMEDIATELY disconnect affected host from all networks (do not shut down)
[ ] Notify IC — this is automatically SEV1
[ ] Do NOT attempt to kill ransomware process or decrypt files yet
[ ] Verify database backups are intact and ISOLATED from affected host
[ ] Snapshot affected system's disk image for forensics

SCOPE ASSESSMENT:
[ ] Determine blast radius: which systems are affected vs. clean
[ ] Check if database host is affected (separate from application server)
[ ] Check if backup storage is affected (critical — determines recovery path)
[ ] Identify the ransomware variant if possible (informs decryption options)

COMMUNICATION:
[ ] Internal: notify all engineering immediately to check their systems
[ ] IC to notify executive team and Legal
[ ] Do NOT communicate externally until scope is understood

RECOVERY PATH A (Backups intact):
[ ] Wipe and rebuild affected host(s) from known-good images
[ ] Restore database from last clean backup
[ ] Determine time of infection; assess data loss window
[ ] Rotate ALL secrets (assume all credentials on affected hosts are compromised)
[ ] Conduct full security audit before returning to production

RECOVERY PATH B (Backups compromised):
[ ] Engage cyber incident response retainer immediately
[ ] Evaluate ransomware negotiation options (with Legal/Executive guidance)
[ ] Assess feasibility of partial data recovery from unaffected systems
[ ] Consider reaching out to CISA / FBI for assistance
[ ] Notify affected users — do not wait for full resolution
```

---

### 5.5 Insider Threat

**Trigger:** Evidence that a current or former employee, contractor, or partner has misused their authorized access.

#### Response Steps

```
INITIAL — CONFIDENTIAL HANDLING REQUIRED:
[ ] This investigation must be handled by IC + Legal/HR only initially
[ ] Do NOT alert the suspected individual or their direct team
[ ] Preserve all evidence before taking any action visible to the suspect

EVIDENCE COLLECTION (COVERT):
[ ] Export complete audit_log history for the suspected user
[ ] Export all login, API call, and data access records
[ ] Capture current access permissions and role assignments
[ ] Check for data downloads, bulk exports, or unusual query patterns
[ ] Review connected_models and OAuth clients created by the user
[ ] Check if any data was sent to external endpoints (egress logs)

LEGAL CONSULTATION (BEFORE TAKING ACTION):
[ ] Consult Legal before revoking access or confronting the individual
[ ] Determine if law enforcement notification is warranted
[ ] Issue legal hold on all evidence
[ ] Determine if this is a disciplinary, civil, or criminal matter

ACCESS REVOCATION (on Legal/HR signal):
[ ] Simultaneously revoke all access: SSO, VPN, database, cloud console, GitHub
[ ] Revoke all API keys and service accounts owned by the individual
[ ] Lock their user account in the Continuum platform
[ ] Recover company equipment

SCOPE OF DAMAGE:
[ ] Determine exactly what data was accessed, copied, or exfiltrated
[ ] Check if any backdoors or rogue admin accounts were created
[ ] Verify system integrity and data integrity for affected areas
[ ] Assess if affected users need to be notified of data exposure

PREVENTION:
[ ] Review and tighten least-privilege access policies
[ ] Implement data loss prevention (DLP) monitoring for bulk downloads
[ ] Conduct access review for all employees with similar access levels
[ ] Run soc2-access-review.ts to identify other over-privileged accounts
```

---

### 5.6 Third-Party / Supply Chain Compromise

**Trigger:** A third-party dependency, vendor, or connected model provider is compromised, potentially affecting Continuum.

#### Detection Indicators
- CVE advisory for a package used in `package.json`
- Notification from AI model provider of a breach
- OAuth2 provider reports their systems were compromised
- `npm audit` or `snyk` finding a critical vulnerability in a dependency

#### Response Steps

```
ASSESSMENT:
[ ] Determine if the compromised component is in the critical path
[ ] Assess if the vulnerability has been exploited against Continuum
[ ] Check if any API keys or tokens for the third-party are potentially exposed
[ ] Review audit_log for unusual interactions with the affected component

CONTAINMENT:
[ ] Disable integration with the compromised third party if feasible
[ ] Rotate all API keys, webhooks, and OAuth tokens for the affected provider
[ ] Block outbound connections to the affected provider's endpoints (if compromised)
[ ] Review all data shared with the third party

FOR COMPROMISED NPM/DEPENDENCY:
[ ] Pin to known-good version or patch version immediately
[ ] Run `npm audit fix` in test environment and review changes
[ ] Deploy patched version through standard deployment pipeline (no shortcuts)
[ ] Scan production environment for signs the vulnerable version was exploited

FOR COMPROMISED AI MODEL PROVIDER:
[ ] Disable connected_models entries for the affected provider
[ ] Rotate provider API keys
[ ] Review what user data was sent to the provider (via audit log)
[ ] Notify users if their data may have been exposed via the provider

RECOVERY:
[ ] Re-enable third-party integration only when provider confirms remediation
[ ] Obtain written confirmation from provider of the breach scope and their remediation
[ ] Evaluate whether to maintain the third-party relationship
[ ] Update vendor risk assessment
```

---

### 5.7 Encryption Key Compromise

**Trigger:** Evidence or suspicion that AES-256 encryption keys used for LMEF profile data, persona data, or other PII have been accessed by unauthorized parties.

> **This is a SEV1 incident by default.**

#### Response Steps

```
IMMEDIATE:
[ ] Page IC immediately — do not handle alone
[ ] Determine which keys are potentially compromised:
    - Application-layer AES-256 keys (used for LMEF profiles, personas)
    - JWT signing secret
    - Database encryption keys (if TDE is used)
[ ] Determine HOW the keys were exposed:
    - Found in logs? (Check all log outputs immediately)
    - Committed to git? (Check git history, invalidate immediately)
    - Stolen from secrets manager? (Check access logs for secrets manager)
    - On compromised host? (See Playbook 5.4)

KEY ROTATION PROCEDURE:
[ ] Generate new AES-256-GCM keys via cryptographically secure random number generator
[ ] Store new keys in secrets manager (NOT in environment variables or code)
[ ] DO NOT rotate in-place — old keys needed to decrypt existing data

DATA RE-ENCRYPTION PROCEDURE:
[ ] Deploy re-encryption job that:
    1. Reads each encrypted record using OLD key
    2. Decrypts the value
    3. Re-encrypts with NEW key
    4. Writes back atomically (transaction)
    5. Logs each re-encryption event to audit_log
[ ] Run re-encryption in batches to avoid locking tables
[ ] Verify re-encryption completion:
    SELECT COUNT(*) FROM lmef_profiles WHERE encrypted_at < '<rotation_start>';
    (should be 0 after completion)
[ ] Retire old keys from secrets manager after verified re-encryption
[ ] Rotate JWT signing secret (all users will need to re-authenticate)

BREACH ASSESSMENT:
[ ] Determine if any encrypted data was accessed while key was exposed
[ ] Check egress logs for data exported from the system
[ ] If data was decrypted by attacker: treat as full data breach (Playbook 5.1)

PREVENTION:
[ ] Implement key rotation on a regular schedule (minimum: annually)
[ ] Enable secrets scanning in CI/CD pipeline (prevent future key exposure in code)
[ ] Restrict secrets manager access to service accounts only (no human access)
[ ] Audit all places where keys are loaded and ensure they are not logged
```

---

### 5.8 Database Exfiltration

**Trigger:** Evidence that database contents have been bulk-copied to an external location.

#### Detection Indicators
- Large outbound data transfer detected
- `pg_dump` or equivalent detected in process list
- Database query returning all rows from a large table (no LIMIT in audit log)
- `COPY TO` command found in pg_log

#### Response Steps

```
IMMEDIATE:
[ ] Block all outbound database connections from the database host
[ ] Identify the method of exfiltration: direct DB connection, API, pg_dump, COPY TO
[ ] Capture and preserve network traffic logs immediately
[ ] Revoke database credentials for any accounts involved

SCOPE:
[ ] Run: SELECT query, calls FROM pg_stat_statements 
         WHERE query ILIKE '%COPY%' OR query ILIKE '%pg_dump%'
         ORDER BY calls DESC;
[ ] Check audit_log for bulk SELECT queries in the incident window
[ ] Identify all tables that may have been exported
[ ] Determine approximate row/data volume exfiltrated

NOTIFICATION:
[ ] If user PII exfiltrated: this triggers GDPR/CCPA notification requirements
[ ] Document the specific PII categories and approximate number of records
[ ] Engage Legal immediately

ERADICATION:
[ ] Revoke all external database access (connection poolers, direct connections)
[ ] Implement network-level control: DB accessible only from app servers (not public)
[ ] Review and restrict pg_hba.conf to allowlist app server IPs only
[ ] Remove or restrict COPY TO privileges
[ ] Enable pgaudit extension for granular query logging
[ ] Rotate all database passwords

RECOVERY:
[ ] Verify database integrity (no data was modified or deleted during exfiltration)
[ ] Run data integrity checks on critical tables
[ ] Notify affected users as required by law
```

---

## 6. Communication Templates

### 6.1 Internal Incident Declaration (SEV1/SEV2)

**Channel:** Secure incident Slack channel / email to IRT  
**Timing:** Within 15 minutes of classification

```
INCIDENT DECLARED — [SEV1/SEV2]
Incident ID: INC-YYYYMMDD-NNN

Summary: [One sentence description]
Detected: [HH:MM UTC]
Current Status: [Investigating / Contained / Eradicating / Recovering]
Incident Commander: [Name]

IMMEDIATE ACTIONS REQUIRED:
- [Name]: [Action]
- [Name]: [Action]

Next update in: