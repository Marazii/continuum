import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('org_memberships', (table) => {
    table
      .uuid('id')
      .primary()
      .defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('org_id')
      .notNullable()
      .references('id')
      .inTable('organizations')
      .onDelete('CASCADE');

    table
      .uuid('user_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');

    table
      .varchar('role', 50)
      .notNullable()
      .checkIn(['admin', 'member'], 'org_memberships_role_check');

    table
      .timestamp('enrolled_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());

    table
      .uuid('enrolled_by')
      .nullable()
      .references('id')
      .inTable('users');

    table
      .varchar('status', 50)
      .notNullable()
      .defaultTo('active')
      .checkIn(['active', 'suspended', 'removed'], 'org_memberships_status_check');

    table.unique(['org_id', 'user_id'], { indexName: 'org_memberships_org_id_user_id_unique' });
  });

  await knex.schema.raw(
    'CREATE INDEX idx_org_memberships_org ON org_memberships(org_id)'
  );

  await knex.schema.raw(
    'CREATE INDEX idx_org_memberships_user ON org_memberships(user_id)'
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('org_memberships');
}