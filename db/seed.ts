import { PrismaClient } from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Simulate pgcrypto symmetric encryption at the application layer for seeding.
 * In production, encryption happens inside PostgreSQL via pgp_sym_encrypt().
 * Here we just base64-encode the value with a prefix so the seed data is
 * clearly "mock-encrypted" and the tests / dev environment can still run.
 */
function mockEncrypt(value: string): string {
  const key = process.env.ENCRYPTION_KEY ?? 'dev-seed-encryption-key-32bytes!!';
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(
    'aes-256-cbc',
    Buffer.from(key.padEnd(32).slice(0, 32)),
    iv,
  );
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `enc:${iv.toString('hex')}:${encrypted.toString('hex')}`;
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function jsonChecksum(obj: unknown): string {
  return sha256(JSON.stringify(obj));
}

// ---------------------------------------------------------------------------
// Seed data definitions
// ---------------------------------------------------------------------------

interface SeedUser {
  email: string;
  username: string;
  displayName: string;
}

const SEED_USERS: SeedUser[] = [
  {
    email: 'alice@example.com',
    username: 'alice',
    displayName: 'Alice Wonderland',
  },
  {
    email: 'bob@example.com',
    username: 'bob',
    displayName: 'Bob Builder',
  },
  {
    email: 'carol@example.com',
    username: 'carol',
    displayName: 'Carol Danvers',
  },
];

// ---------------------------------------------------------------------------
// LMEF dimension templates
// ---------------------------------------------------------------------------

function factualProfile(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: '1.0',
    dimension: 'factual_profile',
    age_range: '25-34',
    location_region: 'North America',
    occupation_category: 'Technology',
    education_level: 'Graduate',
    languages: ['en'],
    ...overrides,
  };
}

function reasoningStyle(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: '1.0',
    dimension: 'reasoning_style',
    primary_style: 'analytical',
    secondary_style: 'systematic',
    abstraction_level: 0.72,
    detail_orientation: 0.68,
    risk_tolerance: 0.45,
    decision_speed: 'deliberate',
    cognitive_biases_noted: [],
    ...overrides,
  };
}

function communicationProfile(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: '1.0',
    dimension: 'communication_profile',
    formality_preference: 0.6,
    verbosity_preference: 0.5,
    preferred_formats: ['structured_prose', 'bullet_lists'],
    directness_score: 0.75,
    humor_tolerance: 0.4,
    terminology_level: 'expert',
    ...overrides,
  };
}

function knowledgeGraph(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: '1.0',
    dimension: 'knowledge_graph',
    primary_domains: [],
    secondary_domains: [],
    skill_nodes: [],
    depth_scores: {},
    breadth_score: 0.5,
    ...overrides,
  };
}

function emotionalFingerprint(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: '1.0',
    dimension: 'emotional_fingerprint',
    baseline_valence: 0.6,
    emotional_range: 0.5,
    empathy_index: 0.7,
    stress_triggers: [],
    motivational_drivers: ['autonomy', 'mastery'],
    emotional_vocabulary_richness: 0.65,
    ...overrides,
  };
}

function privacyMetadata(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: '1.0',
    consent_version: '1.0',
    data_retention_days: 365,
    shareable_dimensions: ['reasoning_style', 'communication_profile'],
    pii_fields_encrypted: ['emotional_fingerprint'],
    anonymization_level: 'pseudonymous',
    gdpr_lawful_basis: 'consent',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Main seed function
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  console.log('🌱  Starting database seed...\n');

  // ------------------------------------------------------------------
  // 1. Create Users
  // ------------------------------------------------------------------
  console.log('👤  Creating users...');

  const createdUsers: Array<{
    id: string;
    email: string;
    username: string;
  }> = [];

  for (const seedUser of SEED_USERS) {
    const user = await prisma.user.upsert({
      where: { email_hash: sha256(seedUser.email) },
      update: {
        username: seedUser.username,
        display_name_encrypted: mockEncrypt(seedUser.displayName),
        is_active: true,
        deleted_at: null,
      },
      create: {
        email_encrypted: mockEncrypt(seedUser.email),
        email_hash: sha256(seedUser.email),
        username: seedUser.username,
        display_name_encrypted: mockEncrypt(seedUser.displayName),
        is_active: true,
      },
    });

    createdUsers.push({ id: user.id, email: seedUser.email, username: seedUser.username });
    console.log(`  ✓ User: ${seedUser.username} (${user.id})`);
  }

  console.log();

  // ------------------------------------------------------------------
  // 2. Create LMEF Profiles
  // ------------------------------------------------------------------
  console.log('📋  Creating LMEF profiles...');

  const profileSeedData: Array<{
    userIndex: number;
    profileName: string;
    isPrimary: boolean;
    privacyLevel: 'PRIVATE' | 'SHARED' | 'PUBLIC';
    knowledgeDomains: string[];
    reasoningStyleOverrides: Record<string, unknown>;
    communicationOverrides: Record<string, unknown>;
  }> = [
    // Alice — primary profile: senior software engineer, analytical
    {
      userIndex: 0,
      profileName: 'Alice — Professional',
      isPrimary: true,
      privacyLevel: 'PRIVATE',
      knowledgeDomains: ['software_engineering', 'distributed_systems', 'machine_learning'],
      reasoningStyleOverrides: {
        primary_style: 'analytical',
        abstraction_level: 0.85,
        detail_orientation: 0.8,
        risk_tolerance: 0.4,
      },
      communicationOverrides: {
        formality_preference: 0.65,
        verbosity_preference: 0.55,
        terminology_level: 'expert',
      },
    },
    // Alice — secondary profile: creative writing persona
    {
      userIndex: 0,
      profileName: 'Alice — Creative',
      isPrimary: false,
      privacyLevel: 'SHARED',
      knowledgeDomains: ['creative_writing', 'narrative_design', 'world_building'],
      reasoningStyleOverrides: {
        primary_style: 'creative',
        abstraction_level: 0.9,
        detail_orientation: 0.6,
        risk_tolerance: 0.7,
      },
      communicationOverrides: {
        formality_preference: 0.3,
        verbosity_preference: 0.8,
        terminology_level: 'mixed',
      },
    },
    // Bob — primary profile: product manager, pragmatic
    {
      userIndex: 1,
      profileName: 'Bob — Professional',
      isPrimary: true,
      privacyLevel: 'PRIVATE',
      knowledgeDomains: ['product_management', 'agile_methodologies', 'market_research'],
      reasoningStyleOverrides: {
        primary_style: 'pragmatic',
        abstraction_level: 0.6,
        detail_orientation: 0.55,
        risk_tolerance: 0.55,
        decision_speed: 'fast',
      },
      communicationOverrides: {
        formality_preference: 0.5,
        verbosity_preference: 0.4,
        preferred_formats: ['bullet_lists', 'tables'],
        terminology_level: 'intermediate',
      },
    },
    // Carol — primary profile: data scientist, inquisitive
    {
      userIndex: 2,
      profileName: 'Carol — Research',
      isPrimary: true,
      privacyLevel: 'PRIVATE',
      knowledgeDomains: ['data_science', 'statistics', 'bioinformatics', 'python'],
      reasoningStyleOverrides: {
        primary_style: 'inquisitive',
        secondary_style: 'analytical',
        abstraction_level: 0.78,
        detail_orientation: 0.9,
        risk_tolerance: 0.35,
        decision_speed: 'deliberate',
      },
      communicationOverrides: {
        formality_preference: 0.7,
        verbosity_preference: 0.7,
        preferred_formats: ['structured_prose', 'mathematical_notation'],
        terminology_level: 'expert',
      },
    },
  ];

  const createdProfiles: Array<{ id: string; userId: string; profileName: string }> = [];

  for (const pSeed of profileSeedData) {
    const owner = createdUsers[pSeed.userIndex];

    const profile = await prisma.lmefProfile.upsert({
      where: {
        // Use a compound selector via a unique fallback approach:
        // We search by user_id + profile_name combination.
        // Prisma requires a unique field; we handle this via findFirst + create/update.
        id: '00000000-0000-0000-0000-000000000000', // force create path via upsert workaround
      },
      update: {},
      create: {
        user_id: owner.id,
        schema_version: '1.0',
        profile_name: pSeed.profileName,
        is_primary: pSeed.isPrimary,
        privacy_level: pSeed.privacyLevel,
      },
    }).catch(async () => {
      // Fallback: find existing or create
      const existing = await prisma.lmefProfile.findFirst({
        where: {
          user_id: owner.id,
          profile_name: pSeed.profileName,
          deleted_at: null,
        },
      });
      if (existing) return existing;
      return prisma.lmefProfile.create({
        data: {
          user_id: owner.id,
          schema_version: '1.0',
          profile_name: pSeed.profileName,
          is_primary: pSeed.isPrimary,
          privacy_level: pSeed.privacyLevel,
        },
      });
    });

    createdProfiles.push({ id: profile.id, userId: owner.id, profileName: pSeed.profileName });
    console.log(`  ✓ Profile: "${pSeed.profileName}" for ${owner.username} (${profile.id})`);

    // ------------------------------------------------------------------
    // 3. Create ProfileVersion for each profile
    // ------------------------------------------------------------------
    const fp = factualProfile({
      occupation_category:
        pSeed.userIndex === 0
          ? 'Software Engineering'
          : pSeed.userIndex === 1
          ? 'Product Management'
          : 'Data Science',
    });
    const rs = reasoningStyle(pSeed.reasoningStyleOverrides);
    const cp = communicationProfile(pSeed.communicationOverrides);
    const kg = knowledgeGraph({
      primary_domains: pSeed.knowledgeDomains.slice(0, 2),
      secondary_domains: pSeed.knowledgeDomains.slice(2),
      depth_scores: Object.fromEntries(pSeed.knowledgeDomains.map((d) => [d, Math.random().toFixed(2)])),
      breadth_score: parseFloat((0.4 + Math.random() * 0.5).toFixed(2)),
    });
    const ef = emotionalFingerprint({
      baseline_valence: parseFloat((0.5 + Math.random() * 0.4).toFixed(2)),
      empathy_index: parseFloat((0.5 + Math.random() * 0.4).toFixed(2)),
    });
    const pm = privacyMetadata({
      shareable_dimensions:
        pSeed.privacyLevel === 'PUBLIC'
          ? ['factual_profile', 'reasoning_style', 'communication_profile']
          : pSeed.privacyLevel === 'SHARED'
          ? ['reasoning_style', 'communication_profile']
          : [],
    });

    const versionBlob = { fp, rs, cp, kg, pm };
    const checksum = jsonChecksum(versionBlob);

    // Check if version 1 already exists
    const existingVersion = await prisma.profileVersion.findUnique({
      where: {
        profile_id_version_number: {
          profile_id: profile.id,
          version_number: 1,
        },
      },
    });

    if (!existingVersion) {
      await prisma.profileVersion.create({
        data: {
          profile_id: profile.id,
          version_number: 1,
          factual_profile: fp,
          reasoning_style: rs,
          communication_profile: cp,
          knowledge_graph: kg,
          emotional_fingerprint_encrypted: mockEncrypt(JSON.stringify(ef)),
          privacy_metadata: pm,
          checksum,
          created_by: owner.id,
        },
      });
      console.log(`    ↳ ProfileVersion v1 created (checksum: ${checksum.slice(0, 12)}...)`);
    } else {
      console.log(`    ↳ ProfileVersion v1 already exists, skipping.`);
    }
  }

  console.log();

  // ------------------------------------------------------------------
  // 4. Create Personas
  // ------------------------------------------------------------------
  console.log('🎭  Creating personas...');

  const personaSeedData: Array<{
    userIndex: number;
    profileIndex: number; // index into createdProfiles
    personaName: string;
    descriptionPlain: string;
    contextTags: string[];
  }> = [
    {
      userIndex: 0,
      profileIndex: 0, // Alice Professional
      personaName: 'Alice — Code Reviewer',
      descriptionPlain:
        'Focused on high-quality, production-ready code. Prefers detailed explanations with examples.',
      contextTags: ['code_review', 'software_engineering', 'technical'],
    },
    {
      userIndex: 0,
      profileIndex: 0, // Alice Professional
      personaName: 'Alice — System Architect',
      descriptionPlain:
        'High-level systems thinking persona. Focuses on scalability, trade-offs, and architecture diagrams.',
      contextTags: ['architecture', 'distributed_systems', 'design'],
    },
    {
      userIndex: 0,
      profileIndex: 1, // Alice Creative
      personaName: 'Alice — Storyteller',
      descriptionPlain:
        'Creative writing persona focused on narrative consistency and world-building depth.',
      contextTags: ['creative_writing', 'storytelling', 'fiction'],
    },
    {
      userIndex: 1,
      profileIndex: 2, // Bob Professional
      personaName: 'Bob — Sprint Planner',
      descriptionPlain: 'Agile-focused persona for sprint planning, backlog grooming, and estimation.',
      contextTags: ['agile', 'sprint_planning', 'product_management'],
    },
    {
      userIndex: 1,
      profileIndex: 2, // Bob Professional
      personaName: 'Bob — Stakeholder Communicator',
      descriptionPlain:
        'High-level communication persona for executive stakeholders. Concise and metrics-driven.',
      contextTags: ['stakeholder_management', 'executive', 'communication'],
    },
    {
      userIndex: 2,
      profileIndex: 3, // Carol Research
      personaName: 'Carol — Data Explorer',
      descriptionPlain:
        'Exploratory data analysis persona. Emphasizes statistical rigour and reproducibility.',
      contextTags: ['data_analysis', 'statistics', 'exploration'],
    },
    {
      userIndex: 2,
      profileIndex: 3, // Carol Research
      personaName: 'Carol — ML Engineer',
      descriptionPlain:
        'Machine learning engineering persona focused on model training, evaluation, and deployment.',
      contextTags: ['machine_learning', 'python', 'mlops'],
    },
  ];

  const createdPersonas: Array<{ id: string; personaName: string; userIndex: number }> = [];

  for (const pSeed of personaSeedData) {
    const owner = createdUsers[pSeed.userIndex];
    const profile = createdProfiles[pSeed.profileIndex];

    // Find existing or create
    let persona = await prisma.persona.findFirst({
      where: {
        user_id: owner.id,
        persona_name: pSeed.personaName,
        deleted_at: null,
      },
    });

    if (!persona) {
      persona = await prisma.persona.create({
        data: {
          user_id: owner.id,
          profile_id: profile.id,
          persona_name: pSeed.personaName,
          description_encrypted: mockEncrypt(pSeed.descriptionPlain),
          context_tags: pSeed.contextTags,
          is_active: true,
        },
      });
      console.log(`  ✓ Persona: "${pSeed.personaName}" (${persona.id})`);
    } else {
      console.log(`  ~ Persona: "${pSeed.personaName}" already exists, skipping.`);
    }

    createdPersonas.push({ id: persona.id, personaName: pSeed.personaName, userIndex: pSeed.userIndex });
  }

  console.log();

  // ------------------------------------------------------------------
  // 5. Create Connected Models
  // ------------------------------------------------------------------
  console.log('🔌  Creating connected models...');

  const connectedModelSeedData: Array<{
    personaIndex: number;
    provider: string;
    modelIdentifier: string;
    apiKeyPlain: string;
    endpointUrl?: string;
    syncEnabled: boolean;
  }> = [
    // Alice — Code Reviewer → GPT-4o
    {
      personaIndex: 0,
      provider: 'openai',
      modelIdentifier: 'gpt-4o',
      apiKeyPlain: 'sk-seed-alice-openai-code-reviewer-xxxxxxxxxxxx',
      syncEnabled: true,
    },
    // Alice — System Architect → Claude 3.5 Sonnet
    {
      personaIndex: 1,
      provider: 'anthropic',
      modelIdentifier: 'claude-3-5-sonnet-20241022',
      apiKeyPlain: 'sk-ant-seed-alice-architect-xxxxxxxxxxxxxxxxxxxx',
      syncEnabled: true,
    },
    // Alice — Storyteller → GPT-4o + local Ollama
    {
      personaIndex: 2,
      provider: 'openai',
      modelIdentifier: 'gpt-4o',
      apiKeyPlain: 'sk-seed-alice-openai-storyteller-xxxxxxxxxxxx',
      syncEnabled: true,
    },
    {
      personaIndex: 2,
      provider: 'ollama',
      modelIdentifier: 'llama3.2:3b',
      apiKeyPlain: 'local-no-key-required',
      endpointUrl: 'http://localhost:11434',
      syncEnabled: false,
    },
    // Bob — Sprint Planner → GPT-4o-mini (cost-optimised)
    {
      personaIndex: 3,
      provider: 'openai',
      modelIdentifier: 'gpt-4o-mini',
      apiKeyPlain: 'sk-seed-bob-openai-sprint-planner-xxxxxxxxxxxx',
      syncEnabled: true,
    },
    // Bob — Stakeholder Communicator → Claude 3 Haiku
    {
      personaIndex: 4,
      provider: 'anthropic',
      modelIdentifier: 'claude-3-haiku-20240307',
      apiKeyPlain: 'sk-ant-seed-bob-stakeholder-xxxxxxxxxxxxxxxxxxxxxx',
      syncEnabled: true,
    },
    // Carol — Data Explorer → GPT-4o + Gemini 1.5 Pro
    {
      personaIndex: 5,
      provider: 'openai',
      modelIdentifier: 'gpt-4o',
      apiKeyPlain: 'sk-seed-carol-openai-data-explorer-xxxxxxxxxxxx',
      syncEnabled: true,
    },
    {
      personaIndex: 5,
      provider: 'google',
      modelIdentifier: 'gemini-1.5-pro',
      apiKeyPlain: 'AIzaSeed-carol-google-data-explorer-xxxxxxxx',
      syncEnabled: true,
    },
    // Carol — ML Engineer → Claude 3.5 Sonnet
    {
      personaIndex: 6,
      provider: 'anthropic',
      modelIdentifier: 'claude-3-5-sonnet-20241022',
      apiKeyPlain: 'sk-ant-seed-carol-ml-engineer-xxxxxxxxxxxxxxxxxxxxxxx',
      syncEnabled: true,
    },
  ];

  for (const cmSeed of connectedModelSeedData) {
    const persona = createdPersonas[cmSeed.personaIndex];

    // Find existing or create
    const existing = await prisma.connectedModel.findFirst({
      where: {
        persona_id: persona.id,
        provider: cmSeed.provider,
        model_identifier: cmSeed.modelIdentifier,
        deleted_at: null,
      },
    });

    if (!existing) {
      const cm = await prisma.connectedModel.create({
        data: {
          persona_id: persona.id,
          provider: cmSeed.provider,
          model_identifier: cmSeed.modelIdentifier,
          api_key_encrypted: mockEncrypt(cmSeed.apiKeyPlain),
          endpoint_url: cmSeed.endpointUrl ?? null,
          sync_enabled: cmSeed.syncEnabled,
        },
      });
      console.log(
        `  ✓ ConnectedModel: ${cmSeed.provider}/${cmSeed.modelIdentifier} → persona "${persona.personaName}" (${cm.id})`,
      );
    } else {
      console.log(
        `  ~ ConnectedModel: ${cmSeed.provider}/${cmSeed.modelIdentifier} → "${persona.personaName}" already exists, skipping.`,
      );
    }
  }

  console.log();

  // ------------------------------------------------------------------
  // 6. Create seed AuditLog entries
  // ------------------------------------------------------------------
  console.log('📝  Creating audit log entries...');

  const auditEntries: Array<{
    userIndex: number;
    action: string;
    entityType: string;
    entityId: string;
    payloadPlain: Record<string, unknown>;
  }> = [
    {
      userIndex: 0,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: createdUsers[0].id,
      payloadPlain: { event: 'seed', username: 'alice' },
    },
    {
      userIndex: 1,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: createdUsers[1].id,
      payloadPlain: { event: 'seed', username: 'bob' },
    },
    {
      userIndex: 2,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: createdUsers[2].id,
      payloadPlain: { event: 'seed', username: 'carol' },
    },
    {
      userIndex: 0,
      action: 'PROFILE_VERSION_CREATED',
      entityType: 'ProfileVersion',
      entityId: createdProfiles[0].id,
      payloadPlain: { version_number: 1, profile_name: createdProfiles[0].profileName },
    },
    {
      userIndex: 1,
      action: 'PROFILE_VERSION_CREATED',
      entityType: 'ProfileVersion',
      entityId: createdProfiles[2].id,
      payloadPlain: { version_number: 1, profile_name: createdProfiles[2].profileName },
    },
    {
      userIndex: 2,
      action: 'PROFILE_VERSION_CREATED',
      entityType: 'ProfileVersion',
      entityId: createdProfiles[3].id,
      payloadPlain: { version_number: 1, profile_name: createdProfiles[3].profileName },
    },
    {
      userIndex: 0,
      action: 'PERSONA_CREATED',
      entityType: 'Persona',
      entityId: createdPersonas[0].id,
      payloadPlain: { persona_name: createdPersonas[0].personaName },
    },
    {
      userIndex: 1,
      action: 'CONNECTED_MODEL_ADDED',
      entityType: 'ConnectedModel',
      entityId: createdPersonas[3].id,
      payloadPlain: { provider: 'openai', model: 'gpt-4o-mini' },
    },
  ];

  for (const entry of auditEntries) {
    const user = createdUsers[entry.userIndex];
    await prisma.auditLog.create({
      data: {
        user_id: user.id,
        action: entry.action,
        entity_type: entry.entityType,
        entity_id: entry.entityId,
        payload_encrypted: mockEncrypt(JSON.stringify(entry.payloadPlain)),
        ip_address_encrypted: mockEncrypt('127.0.0.1'),
        user_agent_hash: sha256('seed-script/1.0'),
      },
    });
    console.log(`  ✓ AuditLog: ${entry.action} for entity ${entry.entityId.slice(0, 8)}...`);
  }

  console.log();

  // ------------------------------------------------------------------
  // Summary
  // ------------------------------------------------------------------
  const counts = await Promise.all([
    prisma.user.count(),
    prisma.lmefProfile.count(),
    prisma.profileVersion.count(),
    prisma.persona.count(),
    prisma.connectedModel.count(),
    prisma.auditLog.count(),
  ]);

  console.log('✅  Seed complete!\n');
  console.log('📊  Database summary:');
  console.log(`    Users:            ${counts[0]}`);
  console.log(`    LMEF Profiles:    ${counts[1]}`);
  console.log(`    Profile Versions: ${counts[2]}`);
  console.log(`    Personas:         ${counts[3]}`);
  console.log(`    Connected Models: ${counts[4]}`);
  console.log(`    Audit Log entries:${counts[5]}`);
  console.log();
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

main()
  .catch((err: unknown) => {
    console.error('❌  Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });