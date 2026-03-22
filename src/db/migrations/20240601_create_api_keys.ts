import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('api_keys', (table) => {
    table
      .uuid('id')
      .primary()
      .defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('user_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');

    table
      .string('key_hash', 64)
      .notNullable()
      .unique();

    table
      .string('key_prefix', 8)
      .notNullable();

    table
      .string('name', 255)
      .notNullable();

    table
      .string('tier', 32)
      .notNullable()
      .defaultTo('free');

    table
      .specificType('scopes', "text[]")
      .notNullable()
      .defaultTo(knex.raw("'{profiles:read,profiles:write}'"));

    table
      .boolean('is_active')
      .notNullable()
      .defaultTo(true);

    table
      .timestamp('last_used_at', { useTz: true })
      .nullable();

    table
      .timestamp('expires_at', { useTz: true })
      .nullable();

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
    'CREATE INDEX IF NOT EXISTS idx_api_keys_key_hash ON api_keys (key_hash)'
  );

  await knex.schema.raw(
    'CREATE INDEX IF NOT EXISTS idx_api_keys_user_id ON api_keys (user_id)'
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('api_keys');
}