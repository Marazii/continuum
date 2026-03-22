import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');

  await knex.schema.createTable('organizations', (table) => {
    table
      .uuid('id')
      .primary()
      .defaultTo(knex.raw('gen_random_uuid()'));

    table
      .string('name', 255)
      .notNullable();

    table
      .string('slug', 100)
      .notNullable()
      .unique();

    table
      .uuid('owner_user_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT')
      .onUpdate('CASCADE');

    table
      .string('tier', 50)
      .notNullable()
      .defaultTo('enterprise');

    table
      .timestamp('created_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());

    table
      .timestamp('updated_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
  });

  await knex.schema.raw(
    'CREATE INDEX idx_organizations_owner ON organizations(owner_user_id)'
  );

  await knex.schema.raw(
    'CREATE INDEX idx_organizations_slug ON organizations(slug)'
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.raw('DROP INDEX IF EXISTS idx_organizations_slug');
  await knex.schema.raw('DROP INDEX IF EXISTS idx_organizations_owner');
  await knex.schema.dropTableIfExists('organizations');
}