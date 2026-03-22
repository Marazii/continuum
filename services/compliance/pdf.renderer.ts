import puppeteer from 'puppeteer';
import { ComplianceReport, DataSubjectRecord, ProcessingModelRecord, ConsentRecord, DeletionRecord, DataCategory } from './report.schema';

export class CompliancePdfRenderer {
  /**
   * Render a ComplianceReport to a PDF Buffer.
   * Uses an HTML template compiled from the report data,
   * then prints via Puppeteer headless Chrome.
   */
  async render(report: ComplianceReport): Promise<Buffer> {
    const html = this.buildHtml(report);
    const browser = await puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--single-process',
        '--disable-gpu',
      ],
    });

    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });

      const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: {
          top: '20mm',
          right: '15mm',
          bottom: '20mm',
          left: '15mm',
        },
        displayHeaderFooter: true,
        headerTemplate: this.buildHeaderTemplate(report),
        footerTemplate: this.buildFooterTemplate(report),
      });

      return Buffer.from(pdfBuffer);
    } finally {
      await browser.close();
    }
  }

  private buildHeaderTemplate(report: ComplianceReport): string {
    return `
      <div style="width: 100%; font-size: 9px; font-family: Arial, sans-serif; padding: 5px 15mm; box-sizing: border-box; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #dee2e6; color: #6c757d;">
        <span>${this.escapeHtml(report.orgName)} — Compliance Report</span>
        <span>Report ID: ${this.escapeHtml(report.reportId)}</span>
        <span>Generated: ${this.formatDate(report.generatedAt)}</span>
      </div>
    `;
  }

  private buildFooterTemplate(report: ComplianceReport): string {
    return `
      <div style="width: 100%; font-size: 9px; font-family: Arial, sans-serif; padding: 5px 15mm; box-sizing: border-box; display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #dee2e6; color: #6c757d;">
        <span>Frameworks: ${report.regulatoryFramework.join(', ')}</span>
        <span>CONFIDENTIAL — For authorized personnel only</span>
        <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
      </div>
    `;
  }

  private buildHtml(report: ComplianceReport): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Compliance Report — ${this.escapeHtml(report.orgName)}</title>
  <style>
    ${this.buildCss()}
  </style>
</head>
<body>
  ${this.buildCoverPage(report)}
  ${this.buildExecutiveSummary(report)}
  ${this.buildArticle30Section(report)}
  ${this.buildDataSubjectsSection(report)}
  ${this.buildProcessingModelsSection(report)}
  ${this.buildConsentSection(report)}
  ${this.buildDeletionSection(report)}
  ${this.buildCCPASection(report)}
  ${this.buildAppendix(report)}
</body>
</html>`;
  }

  private buildCss(): string {
    return `
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }

      body {
        font-family: 'Segoe UI', Arial, sans-serif;
        font-size: 11px;
        color: #212529;
        line-height: 1.5;
        background: #ffffff;
      }

      h1 {
        font-size: 24px;
        font-weight: 700;
        color: #1a1a2e;
        margin-bottom: 8px;
      }

      h2 {
        font-size: 16px;
        font-weight: 600;
        color: #1a1a2e;
        margin-bottom: 12px;
        padding-bottom: 6px;
        border-bottom: 2px solid #4361ee;
      }

      h3 {
        font-size: 13px;
        font-weight: 600;
        color: #343a40;
        margin-bottom: 8px;
        margin-top: 16px;
      }

      h4 {
        font-size: 11px;
        font-weight: 600;
        color: #495057;
        margin-bottom: 6px;
      }

      p {
        margin-bottom: 8px;
      }

      .cover-page {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: flex-start;
        padding: 60px 40px;
        background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
        color: white;
        page-break-after: always;
      }

      .cover-page .org-name {
        font-size: 14px;
        font-weight: 400;
        color: #a8b2d8;
        text-transform: uppercase;
        letter-spacing: 2px;
        margin-bottom: 16px;
      }

      .cover-page h1 {
        font-size: 32px;
        color: white;
        margin-bottom: 8px;
      }

      .cover-page .subtitle {
        font-size: 16px;
        color: #8892b0;
        margin-bottom: 40px;
      }

      .cover-page .meta-grid {
        display: grid;
        grid-template-columns: auto auto;
        gap: 8px 32px;
        margin-bottom: 48px;
      }

      .cover-page .meta-label {
        font-size: 10px;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 1px;
      }

      .cover-page .meta-value {
        font-size: 12px;
        color: #e2e8f0;
        font-weight: 500;
      }

      .cover-page .framework-badges {
        display: flex;
        gap: 12px;
      }

      .badge {
        display: inline-block;
        padding: 3px 10px;
        border-radius: 12px;
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.5px;
        text-transform: uppercase;
      }

      .badge-primary {
        background: #4361ee;
        color: white;
      }

      .badge-secondary {
        background: #7209b7;
        color: white;
      }

      .badge-success {
        background: #2d6a4f;
        color: white;
      }

      .badge-warning {
        background: #e07c00;
        color: white;
      }

      .badge-danger {
        background: #d62828;
        color: white;
      }

      .badge-info {
        background: #0077b6;
        color: white;
      }

      .badge-light {
        background: #e9ecef;
        color: #495057;
      }

      .section {
        padding: 32px 0;
        page-break-inside: avoid;
      }

      .section-break {
        page-break-before: always;
        padding-top: 32px;
      }

      .summary-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 16px;
        margin-bottom: 24px;
      }

      .summary-card {
        background: #f8f9fa;
        border: 1px solid #dee2e6;
        border-radius: 8px;
        padding: 16px;
        text-align: center;
      }

      .summary-card .value {
        font-size: 28px;
        font-weight: 700;
        color: #4361ee;
        line-height: 1;
        margin-bottom: 4px;
      }

      .summary-card .label {
        font-size: 10px;
        color: #6c757d;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .summary-card.danger .value {
        color: #d62828;
      }

      .summary-card.warning .value {
        color: #e07c00;
      }

      .summary-card.success .value {
        color: #2d6a4f;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 16px;
        font-size: 10px;
      }

      thead {
        background: #1a1a2e;
        color: white;
      }

      thead th {
        padding: 8px 10px;
        text-align: left;
        font-weight: 600;
        font-size: 10px;
        letter-spacing: 0.3px;
      }

      tbody tr:nth-child(even) {
        background: #f8f9fa;
      }

      tbody tr:hover {
        background: #e9ecef;
      }

      tbody td {
        padding: 7px 10px;
        border-bottom: 1px solid #dee2e6;
        vertical-align: top;
      }

      .article30-grid {
        display: grid;
        grid-template-columns: 200px 1fr;
        gap: 0;
        border: 1px solid #dee2e6;
        border-radius: 6px;
        overflow: hidden;
        margin-bottom: 16px;
      }

      .article30-label {
        background: #f1f3f5;
        padding: 10px 14px;
        font-weight: 600;
        font-size: 10px;
        color: #495057;
        border-bottom: 1px solid #dee2e6;
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }

      .article30-value {
        padding: 10px 14px;
        border-bottom: 1px solid #dee2e6;
        font-size: 10px;
      }

      .article30-label:last-of-type,
      .article30-value:last-of-type {
        border-bottom: none;
      }

      .tag-list {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }

      .tag {
        display: inline-block;
        padding: 2px 8px;
        background: #e9ecef;
        border-radius: 10px;
        font-size: 9px;
        color: #495057;
        font-weight: 500;
      }

      .tag.sensitive {
        background: #fff3cd;
        color: #856404;
      }

      .tag.model {
        background: #cfe2ff;
        color: #084298;
      }

      .info-box {
        background: #e7f3ff;
        border-left: 4px solid #4361ee;
        padding: 12px 16px;
        border-radius: 0 6px 6px 0;
        margin-bottom: 16px;
        font-size: 10px;
        color: #1e3a5f;
      }

      .warning-box {
        background: #fff3cd;
        border-left: 4px solid #e07c00;
        padding: 12px 16px;
        border-radius: 0 6px 6px 0;
        margin-bottom: 16px;
        font-size: 10px;
        color: #664d03;
      }

      .data-subject-card {
        border: 1px solid #dee2e6;
        border-radius: 6px;
        padding: 14px;
        margin-bottom: 12px;
        page-break-inside: avoid;
      }

      .data-subject-card .header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 10px;
        padding-bottom: 8px;
        border-bottom: 1px solid #dee2e6;
      }

      .data-subject-card .header .email {
        font-weight: 600;
        font-size: 11px;
        color: #1a1a2e;
      }

      .data-subject-card .header .id {
        font-size: 9px;
        color: #6c757d;
        font-family: monospace;
      }

      .detail-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }

      .detail-item .detail-label {
        font-size: 9px;
        color: #6c757d;
        text-transform: uppercase;
        letter-spacing: 0.3px;
        margin-bottom: 2px;
      }

      .detail-item .detail-value {
        font-size: 10px;
        color: #212529;
      }

      .consent-given {
        color: #2d6a4f;
        font-weight: 600;
      }

      .consent-withdrawn {
        color: #d62828;
        font-weight: 600;
      }

      .no-consent {
        color: #6c757d;
        font-style: italic;
      }

      .model-card {
        border: 1px solid #dee2e6;
        border-radius: 6px;
        padding: 14px;
        margin-bottom: 12px;
        page-break-inside: avoid;
      }

      .model-card .model-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 10px;
      }

      .model-card .model-name {
        font-size: 13px;
        font-weight: 700;
        color: #1a1a2e;
      }

      .model-card .element-count {
        font-size: 20px;
        font-weight: 700;
        color: #4361ee;
      }

      .model-card .element-label {
        font-size: 9px;
        color: #6c757d;
        text-align: right;
      }

      .confidential-banner {
        background: #d62828;
        color: white;
        text-align: center;
        padding: 6px;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 2px;
        text-transform: uppercase;
        margin-bottom: 0;
      }

      .section-number {
        display: inline-block;
        background: #4361ee;
        color: white;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        text-align: center;
        line-height: 24px;
        font-size: 12px;
        font-weight: 700;
        margin-right: 8px;
        flex-shrink: 0;
      }

      .section-title-row {
        display: flex;
        align-items: center;
        margin-bottom: 16px;
      }

      .deletion-entry {
        background: #fff5f5;
        border: 1px solid #ffd0d0;
        border-radius: 6px;
        padding: 12px;
        margin-bottom: 8px;
        page-break-inside: avoid;
      }

      .deletion-entry .deletion-id {
        font-family: monospace;
        font-size: 9px;
        color: #6c757d;
      }

      .deletion-entry .deletion-date {
        font-weight: 600;
        color: #d62828;
      }

      .ccpa-section {
        background: #f8f0ff;
        border: 1px solid #d0a8ff;
        border-radius: 8px;
        padding: 16px;
        margin-bottom: 16px;
      }

      .progress-bar-container {
        background: #e9ecef;
        border-radius: 4px;
        height: 8px;
        margin-top: 4px;
        overflow: hidden;
      }

      .progress-bar {
        height: 100%;
        border-radius: 4px;
        background: #4361ee;
      }

      .page-break {
        page-break-before: always;
      }

      .appendix-item {
        border: 1px solid #dee2e6;
        border-radius: 6px;
        padding: 12px;
        margin-bottom: 8px;
        font-size: 10px;
      }

      .text-muted {
        color: #6c757d;
      }

      .text-center {
        text-align: center;
      }

      .mono {
        font-family: 'Courier New', monospace;
        font-size: 9px;
      }

      hr {
        border: none;
        border-top: 1px solid #dee2e6;
        margin: 16px 0;
      }

      .two-col {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
      }

      .three-col {
        display: grid;
        grid-template-columns: 1fr 1fr 1fr;
        gap: 16px;
      }
    `;
  }

  private buildCoverPage(report: ComplianceReport): string {
    const frameworks = report.regulatoryFramework
      .map(f => `<span class="badge ${f === 'GDPR' ? 'badge-primary' : 'badge-secondary'}">${f}</span>`)
      .join('');

    return `
      <div class="confidential-banner">Confidential — Authorized Personnel Only</div>
      <div class="cover-page">
        <div class="org-name">${this.escapeHtml(report.orgName)}</div>
        <h1>Compliance Report</h1>
        <div class="subtitle">GDPR / CCPA Data Processing Audit</div>

        <div class="meta-grid">
          <div class="meta-label">Report ID</div>
          <div class="meta-value mono">${this.escapeHtml(report.reportId)}</div>

          <div class="meta-label">Generated</div>
          <div class="meta-value">${this.formatDate(report.generatedAt)}</div>

          <div class="meta-label">Generated By</div>
          <div class="meta-value mono">${this.escapeHtml(report.generatedBy)}</div>

          <div class="meta-label">Reporting Period</div>
          <div class="meta-value">${this.formatDate(report.reportPeriod.from)} – ${this.formatDate(report.reportPeriod.to)}</div>

          <div class="meta-label">Organization ID</div>
          <div class="meta-value mono">${this.escapeHtml(report.orgId)}</div>

          <div class="meta-label">Data Subjects</div>
          <div class="meta-value">${report.summary.totalDataSubjects.toLocaleString()}</div>
        </div>

        <div class="framework-badges">${frameworks}</div>
      </div>
    `;
  }

  private buildExecutiveSummary(report: ComplianceReport): string {
    const { summary } = report;
    const consentRate = summary.totalDataSubjects > 0
      ? Math.round((summary.consentedSubjects / summary.totalDataSubjects) * 100)
      : 0;
    const deletionRate = (summary.pendingDeletions + summary.deletionsCompleted) > 0
      ? Math.round((summary.deletionsCompleted / (summary.pendingDeletions + summary.deletionsCompleted)) * 100)
      : 100;

    return `
      <div class="section section-break">
        <div class="section-title-row">
          <span class="section-number">1</span>
          <h2 style="margin-bottom:0;border-bottom:none;">Executive Summary</h2>
        </div>

        <div class="info-box">
          This report covers data processing activities for <strong>${this.escapeHtml(report.orgName)}</strong>
          between <strong>${this.formatDate(report.reportPeriod.from)}</strong> and
          <strong>${this.formatDate(report.reportPeriod.to)}</strong>.
          It is prepared in accordance with GDPR Article 30 (Records of Processing Activities)
          and applicable CCPA requirements.
        </div>

        <div class="summary-grid">
          <div class="summary-card">
            <div class="value">${summary.totalDataSubjects.toLocaleString()}</div>
            <div class="label">Data Subjects</div>
          </div>
          <div class="summary-card">
            <div class="value">${summary.totalContextElements.toLocaleString()}</div>
            <div class="label">Context Elements</div>
          </div>
          <div class="summary-card">
            <div class="value">${summary.modelsWithData}</div>
            <div class="label">AI Models Active</div>
          </div>
          <div class="summary-card ${summary.sensitiveDataSubjects > 0 ? 'warning' : 'success'}">
            <div class="value">${summary.sensitiveDataSubjects}</div>
            <div class="label">Sensitive Data Subjects</div>
          </div>
        </div>

        <div class="summary-grid">
          <div class="summary-card ${consentRate < 80 ? 'warning' : 'success'}">
            <div class="value">${consentRate}%</div>
            <div class="label">Consent Rate</div>
          </div>
          <div class="summary-card">
            <div class="value">${summary.consentedSubjects}</div>
            <div class="label">Consented Subjects</div>
          </div>
          <div class="summary-card ${summary.pendingDeletions > 0 ? 'danger' : 'success'}">
            <div class="value">${summary.pendingDeletions}</div>
            <div class="label">Pending Deletions</div>
          </div>
          <div class="summary-card success">
            <div class="value">${summary.deletionsCompleted}</div>
            <div class="label">Deletions Completed</div>
          </div>
        </div>

        <div class="two-col">
          <div>
            <h4>Consent Coverage</h4>
            <div style="font-size:10px; margin-bottom:4px;">${summary.consentedSubjects} of ${summary.totalDataSubjects} subjects have provided consent (${consentRate}%)</div>
            <div class="progress-bar-container">
              <div class="progress-bar" style="width: ${consentRate}%; background: ${consentRate >= 80 ? '#2d6a4f' : '#e07c00'};"></div>
            </div>
          </div>
          <div>
            <h4>Deletion Request Completion</h4>
            <div style="font-size:10px; margin-bottom:4px;">${summary.deletionsCompleted} of ${summary.deletionsCompleted + summary.pendingDeletions} requests completed (${deletionRate}%)</div>
            <div class="progress-bar-container">
              <div class="progress-bar" style="width: ${deletionRate}%; background: ${deletionRate === 100 ? '#2d6a4f' : '#e07c00'};"></div>
            </div>
          </div>
        </div>

        ${summary.pendingDeletions > 0 ? `
        <div class="warning-box" style="margin-top:16px;">
          ⚠ <strong>${summary.pendingDeletions} deletion request(s) are pending.</strong>
          These must be completed within the statutory timeframe (30 days under GDPR, 45 days under CCPA).
          Review the Deletion Records section for details.
        </div>` : ''}
      </div>
    `;
  }

  private buildArticle30Section(report: ComplianceReport): string {
    const a30 = report.article30Record;

    const securityMeasures = a30.securityMeasures
      .map(m => `<span class="tag">${this.escapeHtml(m)}</span>`)
      .join('');

    const dataCategories = a30.dataCategories
      .map(c => `<span class="tag">${this.escapeHtml(c)}</span>`)
      .join('');

    const purposes = a30.processingPurposes
      .map(p => `<span class="tag">${this.escapeHtml(p)}</span>`)
      .join('');

    const subjectCategories = a30.dataSubjectCategories
      .map(s => `<span class="tag">${this.escapeHtml(s)}</span>`)
      .join('');

    const thirdCountry = a30.thirdCountryTransfers.length > 0
      ? a30.thirdCountryTransfers.map(t => `<span class="tag">${this.escapeHtml(t)}</span>`).join('')
      : '<span class="text-muted">None</span>';

    return `
      <div class="section section-break">
        <div class="section-title-row">
          <span class="section-number">2</span>
          <h2 style="margin-bottom:0;border-bottom:none;">GDPR Article 30 — Record of Processing Activities</h2>
        </div>

        <div class="info-box">
          As required under Article 30 of the General Data Protection Regulation (EU) 2016/679,
          the following is the Record of Processing Activities maintained by the data controller.
        </div>

        <div class="article30-grid">
          <div class="article30-label">Controller Name</div>
          <div class="article30-value">${this.escapeHtml(a30.controllerName)}</div>

          <div class="article30-label">Controller Contact / DPO</div>
          <div class="article30-value">${this.escapeHtml(a30.controllerContact)}</div>

          <div class="article30-label">Processing Activity</div>
          <div class="article30-value"><strong>${this.escapeHtml(a30.processingActivityName)}</strong></div>

          <div class="article30-label">Description</div>
          <div class="article30-value">${this.escapeHtml(a30.description)}</div>

          <div class="article30-label">Data Subject Categories</div>
          <div class="article30-value"><div class="tag-list">${subjectCategories}</div></div>

          <div class="article30-label">Data Categories</div>
          <div class="article30-value"><div class="tag-list">${dataCategories}</div></div>

          <div class="article30-label">Processing Purposes</div>
          <div class="article30-value"><div class="tag-list">${purposes}</div></div>

          <div class="article30-label">Legal Basis</div>
          <div class="article30-value">
            <span class="badge badge-primary">${this.formatLegalBasis(a30.legalBasis)}</span>
          </div>

          <div class="article30-label">Third Country Transfers</div>
          <div class="article30-value"><div class="tag-list">${thirdCountry}</div></div>

          <div class="article30-label">Security Measures</div>
          <div class="article30-value"><div class="tag-list">${securityMeasures}</div></div>

          <div class="article30-label">Retention Policy</div>
          <div class="article30-value">${this.escapeHtml(a30.retentionPolicy)}</div>
        </div>
      </div>
    `;
  }

  private buildDataSubjectsSection(report: ComplianceReport): string {
    if (report.dataSubjects.length === 0) {
      return `
        <div class="section section-break">
          <div class="section-title-row">
            <span class="section-number">3</span>
            <h2 style="margin-bottom:0;border-bottom:none;">Data Subject Records</h2>
          </div>
          <p class="text-muted">No data subject records found for this reporting period.</p>
        </div>
      `;
    }

    // Show table for large sets, cards for smaller
    const useTable = report.dataSubjects.length > 20;

    let content = '';
    if (useTable) {
      content = this.buildDataSubjectsTable(report.dataSubjects);
    } else {
      content = report.dataSubjects.map(ds => this.buildDataSubjectCard(ds)).join('');
    }

    return `
      <div class="section section-break">
        <div class="section-title-row">
          <span class="section-number">3</span>
          <h2 style="margin-bottom:0;border-bottom:none;">Data Subject Records (${report.dataSubjects.length.toLocaleString()})</h2>
        </div>

        <p class="text-muted" style="margin-bottom:16px;">
          Individual records of personal data held and processed for each data subject within the reporting period.
        </p>

        ${content}
      </div>
    `;
  }

  private buildDataSubjectsTable(subjects: DataSubjectRecord[]): string {
    const rows = subjects.map(ds => {
      const consentStatus = ds.consentTimestamp
        ? (ds.consentWithdrawnAt
            ? `<span class="consent-withdrawn">Withdrawn</span>`
            : `<span class="consent-given">Given</span>`)
        : `<span class="no-consent">None</span>`;

      return `
        <tr>
          <td><span class="mono">${this.escapeHtml(ds.userId.substring(0, 8))}...</span></td>
          <td>${this.escapeHtml(ds.userEmail)}</td>
          <td><div class="tag-list">${ds.dataCategories.map(c => `<span class="tag">${c}</span>`).join('')}</div></td>
          <td>${this.formatLegalBasis(ds.legalBasis)}</td>
          <td>${consentStatus}</td>
          <td>${ds.retentionPeriod}</td>
          <td>${ds.deletionRecords.length}</td>
        </tr>
      `;
    }).join('');

    return `
      <table>
        <thead>
          <tr>
            <th>User ID</th>
            <th>Email</th>
            <th>Data Categories</th>
            <th>Legal Basis</th>
            <th>Consent</th>
            <th>Retention</th>
            <th>Deletions</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    `;
  }

  private buildDataSubjectCard(ds: DataSubjectRecord): string {
    const consentStatus = ds.consentTimestamp
      ? (ds.consentWithdrawnAt
          ? `<span class="consent-withdrawn">Withdrawn ${this.formatDate(ds.consentWithdrawnAt)}</span>`
          : `<span class="consent-given">Given ${this.formatDate(ds.consentTimestamp)}</span>`)
      : `<span class="no-consent">Not provided</span>`;

    const categories = ds.dataCategories
      .map(c => `<span class="tag">${c}</span>`)
      .join('');

    const purposes = ds.processingPurposes
      .map(p => `<span class="tag">${this.escapeHtml(p)}</span>`)
      .join('');

    const recipients = ds.thirdPartyRecipients.length > 0
      ? ds.thirdPartyRecipients.map(r => `<span class="tag model">${this.escapeHtml(r)}</span>`).join('')
      : '<span class="text-muted">None</span>';

    return `
      <div class="data-subject-card">
        <div class="header">
          <div>
            <div class="email">${this.escapeHtml(ds.userEmail)}</div>
            <div class="id">${this.escapeHtml(ds.userId)}</div>
          </div>
          <div style="text-align:right;">
            <span class="badge ${ds.deletionRecords.length > 0 ? 'badge-warning' : 'badge-success'}">${ds.deletionRecords.length} deletion(s)</span>
          </div>
        </div>

        <div class="detail-grid">
          <div class="detail-item">
            <div class="detail-label">Data Categories</div>
            <div class="detail-value"><div class="tag-list">${categories || '<span class="text-muted">None</span>'}</div></div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Processing Purposes</div>
            <div class="detail-value"><div class="tag-list">${purposes || '<span class="text-muted">None</span>'}</div></div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Legal Basis</div>
            <div class="detail-value"><span class="badge badge-info">${this.formatLegalBasis(ds.legalBasis)}</span></div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Consent Status</div>
            <div class="detail-value">${consentStatus}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Retention Period</div>
            <div class="detail-value">${this.escapeHtml(ds.retentionPeriod)}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Third-Party Recipients</div>
            <div class="detail-value"><div class="tag-list">${recipients}</div></div>
          </div>
        </div>
      </div>
    `;
  }

  private buildProcessingModelsSection(report: ComplianceReport): string {
    if (report.processingModels.length === 0) {
      return `
        <div class="section section-break">
          <div class="section-title-row">
            <span class="section-number">4</span>
            <h2 style="margin-bottom:0;border-bottom:none;">AI Processing Models</h2>
          </div>
          <p class="text-muted">No AI processing model records found for this period.</p>
        </div>
      `;
    }

    const modelCards = report.processingModels.map(m => this.buildModelCard(m)).join('');

    return `
      <div class="section section-break">
        <div class="section-title-row">
          <span class="section-number">4</span>
          <h2 style="margin-bottom:0;border-bottom:none;">AI Processing Models (${report.processingModels.length})</h2>
        </div>

        <p class="text-muted" style="margin-bottom:16px;">
          Breakdown of AI/LLM models that have processed personal data within the reporting period,
          including context element counts, data categories, and sensitive data flags.
        </p>

        ${modelCards}
      </div>
    `;
  }

  private buildModelCard(model: ProcessingModelRecord): string {
    const categories = model.dataCategories
      .map(c => `<span class="tag">${c}</span>`)
      .join('');

    const sensitiveFlags = model.sensitiveDataFlags.length > 0
      ? model.sensitiveDataFlags.map(f => `<span class="tag sensitive">${this.escapeHtml(f)}</span>`).join('')
      : '<span class="text-muted">None</span>';

    const migrationIds = model.migrationIds.length > 0
      ? model.migrationIds.map(id => `<span class="mono">${this.escapeHtml(id.substring(0, 8))}...</span>`).join(', ')
      : '<span class="text-muted">None</span>';

    return `
      <div class="model-card">
        <div class="model-header">
          <div>
            <div class="model-name">${this.escapeHtml(model.modelName)}</div>
            <div style="font-size:9px;color:#6c757d;">
              First processed: ${this.formatDate(model.firstProcessedAt)} &nbsp;|&nbsp;
              Last processed: ${this.formatDate(model.lastProcessedAt)}
            </div>
          </div>
          <div style="text-align:right;">
            <div class="element-count">${model.contextElementCount.toLocaleString()}</div>
            <div class="element-label">Context Elements</div>
          </div>
        </div>

        <div class="detail-grid">
          <div class="detail-item">
            <div class="detail-label">Data Categories</div>
            <div class="detail-value"><div class="tag-list">${categories || '<span class="text-muted">None</span>'}</div></div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Sensitive Data Flags</div>
            <div class="detail-value"><div class="tag-list">${sensitiveFlags}</div></div>
          </div>
          <div class="detail-item" style="grid-column: span 2;">
            <div class="detail-label">Associated Migration IDs</div>
            <div class="detail-value">${migrationIds}</div>
          </div>
        </div>
      </div>
    `;
  }

  private buildConsentSection(report: ComplianceReport): string {
    if (report.consentRecords.length === 0) {
      return `
        <div class="section section-break">
          <div class="section-title-row">
            <span class="section-number">5</span>
            <h2 style="margin-bottom:0;border-bottom:none;">Consent Records</h2>
          </div>
          <p class="text-muted">No consent records found for this period.</p>
        </div>
      `;
    }

    const rows = report.consentRecords.map(cr => {
      const status = cr.consentGiven
        ? (cr.consentWithdrawnAt
            ? `<span class="consent-withdrawn">Withdrawn</span>`
            : `<span class="consent-given">Active</span>`)
        : `<span class="no-consent">Not Given</span>`;

      const sharedData = cr.dataShared.length > 0
        ? cr.dataShared.map(d => `<span class="tag">${this.escapeHtml(d)}</span>`).join('')
        : '<span class="text-muted">—</span>';

      return `
        <tr>
          <td><span class="mono">${this.escapeHtml(cr.userId.substring(0, 8))}...</span></td>
          <td><span class="badge badge-info" style="font-size:9px;">${this.escapeHtml(cr.modelName)}</span></td>
          <td>${status}</td>
          <td>${cr.consentTimestamp ? this.formatDate(cr.consentTimestamp) : '—'}</td>
          <td>${cr.consentWithdrawnAt ? this.formatDate(cr.consentWithdrawnAt) : '—'}</td>
          <td><div class="tag-list">${sharedData}</div></td>
        </tr>
      `;
    }).join('');

    return `
      <div class="section section-break">
        <div class="section-title-row">
          <span class="section-number">5</span>
          <h2 style="margin-bottom:0;border-bottom:none;">Consent Records (${report.consentRecords.length})</h2>
        </div>

        <p class="text-muted" style="margin-bottom:16px;">
          Per-model consent records showing consent status, timestamps, and data categories shared
          with each AI model. Records are extracted from LMEF privacy blocks and migration history.
        </p>

        <table>
          <thead>
            <tr>
              <th>User ID</th>
              <th>Model</th>
              <th>Status</th>
              <th>Consent Given</th>
              <th>Consent Withdrawn</th>
              <th>Data Shared</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    `;
  }

  private buildDeletionSection(report: ComplianceReport): string {
    if (report.deletionRecords.length === 0) {
      return `
        <div class="section section-break">
          <div class="section-title-row">
            <span class="section-number">6</span>
            <h2 style="margin-bottom:0;border-bottom:none;">Deletion Records (GDPR Article 17)</h2>
          </div>
          <p class="text-muted">No deletion records found for this reporting period.</p>
        </div>
      `;
    }

    const entries = report.deletionRecords.map(dr => this.buildDeletionEntry(dr)).join('');

    return `
      <div class="section section-break">
        <div class="section-title-row">
          <span class="section-number">6</span>
          <h2 style="margin-bottom:0;border-bottom:none;">Deletion Records — GDPR Article 17 (${report.deletionRecords.length})</h2>
        </div>

        <div class="info-box">
          The following records document erasure actions taken in response to data subject deletion requests
          (Right to Erasure / Right to be Forgotten) as required under GDPR Article 17.
        </div>

        ${entries}
      </div>
    `;
  }

  private buildDeletionEntry(dr: DeletionRecord): string {
    const propagated = dr.propagatedToModels.length > 0
      ? dr.propagatedToModels.map(m => `<span class="tag model">${this.escapeHtml(m)}</span>`).join('')
      : '<span class="text-muted">No propagation required</span>';

    return `
      <div class="deletion-entry">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px;">
          <div>
            <div class="deletion-id">Element ID: ${this.escapeHtml(dr.elementId)}</div>
            <div style="font-size:10px;margin-top:2px;">${this.escapeHtml(dr.reason)}</div>
          </div>
          <div style="text-align:right;">
            <div class="deletion-date">${this.formatDate(dr.deletedAt)}</div>
            <div style="font-size:9px;color:#6c757d;">by ${this.escapeHtml(dr.deletedBy)}</div>
          </div>
        </div>
        <div>
          <span style="font-size:9px;color:#6c757d;text-transform:uppercase;letter-spacing:0.3px;">Propagated to:</span>
          <div class="tag-list" style="margin-top:4px;">${propagated}</div>
        </div>
      </div>
    `;
  }

  private buildCCPASection(report: ComplianceReport): string {
    const { ccpaDisclosures } = report;

    const sold = ccpaDisclosures.categoriesSold.length > 0
      ? ccpaDisclosures.categoriesSold.map(c => `<span class="tag">${c}</span>`).join('')
      : '<span class="text-muted">None</span>';

    const disclosed = ccpaDisclosures.categoriesDisclosed.length > 0
      ? ccpaDisclosures.categoriesDisclosed.map(c => `<span class="tag">${c}</span>`).join('')
      : '<span class="text-muted">None</span>';

    const optOutRows = ccpaDisclosures.optOutRecords.length > 0
      ? ccpaDisclosures.optOutRecords.map(o => `
        <tr>
          <td><span class="mono">${this.escapeHtml(o.userId.substring(0, 8))}...</span></td>
          <td>${this.formatDate(o.optedOutAt)}</td>
        </tr>
      `).join('')
      : `<tr><td colspan="2" class="text-muted text-center">No opt-out records in this period</td></tr>`;

    return `
      <div class="section section-break">
        <div class="section-title-row">
          <span class="section-number">7</span>
          <h2 style="margin-bottom:0;border-bottom:none;">CCPA Disclosures</h2>
        </div>