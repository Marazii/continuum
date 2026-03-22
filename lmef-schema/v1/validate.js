#!/usr/bin/env node
/**
 * LMEF v1.0 — Validation CLI
 *
 * Usage:
 *   node validate.js <file1.lmef.json> [file2.lmef.json ...]
 *   node validate.js examples/example-minimal-profile.lmef.json
 *   node validate.js examples/*.lmef.json
 *
 * Exit codes:
 *   0  — all files passed validation
 *   1  — one or more files failed validation or a runtime error occurred
 */

'use strict';

const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------------------
// Dependency bootstrap — install Ajv on first run if needed
// ---------------------------------------------------------------------------
let Ajv;
try {
  Ajv = require('ajv');
} catch (_) {
  console.error(
    '\n[LMEF Validator] Ajv not found. Run the following command first:\n'
    + '  npm install ajv ajv-formats\n'
  );
  process.exit(1);
}

let addFormats;
try {
  addFormats = require('ajv-formats');
} catch (_) {
  console.error(
    '\n[LMEF Validator] ajv-formats not found. Run the following command first:\n'
    + '  npm install ajv ajv-formats\n'
  );
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Setup Ajv
// ---------------------------------------------------------------------------
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

// ---------------------------------------------------------------------------
// Load schema
// ---------------------------------------------------------------------------
const SCHEMA_PATH = path.resolve(__dirname, 'lmef.schema.json');

if (!fs.existsSync(SCHEMA_PATH)) {
  console.error(`[LMEF Validator] Schema file not found: ${SCHEMA_PATH}`);
  process.exit(1);
}

let schema;
try {
  schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8'));
} catch (err) {
  console.error(`[LMEF Validator] Failed to parse schema JSON: ${err.message}`);
  process.exit(1);
}

const validate = ajv.compile(schema);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const RESET = '\x1b[0m';
const GREEN = '\x1b[32m';
const RED   = '\x1b[31m';
const BOLD  = '\x1b[1m';
const DIM   = '\x1b[2m';

function ok(msg)   { console.log(`${GREEN}  ✓${RESET} ${msg}`); }
function fail(msg) { console.log(`${RED}  ✗${RESET} ${msg}`); }
function info(msg) { console.log(`${DIM}    ${msg}${RESET}`); }

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const args = process.argv.slice(2);

if (args.length === 0) {
  console.log(`${BOLD}LMEF v1.0 Validator${RESET}`);
  console.log();
  console.log('Usage: node validate.js <file.lmef.json> [file2.lmef.json ...]');
  console.log();
  console.log('Examples:');
  console.log('  node validate.js examples/example-minimal-profile.lmef.json');
  console.log('  node validate.js examples/example-analytical-profile.lmef.json examples/example-creative-profile.lmef.json');
  console.log();
  process.exit(0);
}

console.log();
console.log(`${BOLD}LMEF v1.0 Validator${RESET}`);
console.log(`Schema: ${DIM}${SCHEMA_PATH}${RESET}`);
console.log();

let passed = 0;
let failed = 0;
const errors = [];

for (const arg of args) {
  const filePath = path.resolve(arg);
  const label = path.relative(process.cwd(), filePath);

  if (!fs.existsSync(filePath)) {
    fail(`${label} — file not found`);
    failed++;
    errors.push({ file: label, errors: [{ message: 'File not found' }] });
    continue;
  }

  let doc;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    doc = JSON.parse(raw);
  } catch (err) {
    fail(`${label} — JSON parse error: ${err.message}`);
    failed++;
    errors.push({ file: label, errors: [{ message: `JSON parse error: ${err.message}` }] });
    continue;
  }

  const valid = validate(doc);

  if (valid) {
    ok(`${label}`);
    info(`subject_id: ${doc.subject_id || '(missing)'}  |  lmef_version: ${doc.lmef_version || '(missing)'}`);
    passed++;
  } else {
    fail(`${label}`);
    for (const err of validate.errors) {
      const loc = err.instancePath || '(root)';
      info(`${RED}[${loc}]${RESET} ${err.message}` + (err.params ? ` — ${JSON.stringify(err.params)}` : ''));
    }
    failed++;
    errors.push({ file: label, errors: validate.errors });
  }
}

console.log();
console.log('─'.repeat(60));
console.log(
  `Results: ${GREEN}${passed} passed${RESET}  ${failed > 0 ? RED : ''}${failed} failed${RESET}  (${passed + failed} total)`
);
console.log();

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
