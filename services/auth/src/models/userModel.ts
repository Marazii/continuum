import { Knex } from 'knex';
import { User } from '../types/auth';

interface UserRow {
  id: string;
  email: string;
  password_hash: string | null;
  email_verified: boolean;
  tier: string;
  created_at: Date;
  updated_at: Date;
}

function rowToUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    emailVerified: row.email_verified,
    tier: row.tier as 'free' | 'pro' | 'enterprise',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class UserModel {
  constructor(private db: Knex) {}

  async findById(id: string): Promise<User | null> {
    const row = await this.db<UserRow>('users').where({ id }).first();
    if (!row) return null;
    return rowToUser(row);
  }

  async findByEmail(email: string): Promise<User | null> {
    const row = await this.db<UserRow>('users')
      .where({ email: email.toLowerCase().trim() })
      .first();
    if (!row) return null;
    return rowToUser(row);
  }

  async create(input: {
    email: string;
    passwordHash: string | null;
    emailVerified: boolean;
    tier?: string;
  }): Promise<User> {
    const [row] = await this.db<UserRow>('users')
      .insert({
        email: input.email.toLowerCase().trim(),
        password_hash: input.passwordHash,
        email_verified: input.emailVerified,
        tier: input.tier ?? 'free',
        updated_at: this.db.fn.now(),
      })
      .returning('*');

    if (!row) {
      throw new Error('Failed to create user: no row returned');
    }

    return rowToUser(row);
  }

  async updateEmailVerified(id: string, verified: boolean): Promise<void> {
    const count = await this.db<UserRow>('users').where({ id }).update({
      email_verified: verified,
      updated_at: this.db.fn.now(),
    });

    if (count === 0) {
      throw new Error(`User not found: ${id}`);
    }
  }

  async updatePassword(id: string, passwordHash: string): Promise<void> {
    const count = await this.db<UserRow>('users').where({ id }).update({
      password_hash: passwordHash,
      updated_at: this.db.fn.now(),
    });

    if (count === 0) {
      throw new Error(`User not found: ${id}`);
    }
  }

  async updateTier(id: string, tier: string): Promise<void> {
    const count = await this.db<UserRow>('users').where({ id }).update({
      tier,
      updated_at: this.db.fn.now(),
    });

    if (count === 0) {
      throw new Error(`User not found: ${id}`);
    }
  }

  async update(
    id: string,
    fields: Partial<{
      email: string;
      passwordHash: string | null;
      emailVerified: boolean;
      tier: string;
    }>
  ): Promise<User> {
    const updateData: Partial<UserRow> & { updated_at?: ReturnType<Knex['fn']['now']> } = {
      updated_at: this.db.fn.now(),
    };

    if (fields.email !== undefined) {
      updateData.email = fields.email.toLowerCase().trim();
    }
    if (fields.passwordHash !== undefined) {
      updateData.password_hash = fields.passwordHash;
    }
    if (fields.emailVerified !== undefined) {
      updateData.email_verified = fields.emailVerified;
    }
    if (fields.tier !== undefined) {
      updateData.tier = fields.tier;
    }

    const [row] = await this.db<UserRow>('users')
      .where({ id })
      .update(updateData)
      .returning('*');

    if (!row) {
      throw new Error(`User not found: ${id}`);
    }

    return rowToUser(row);
  }

  async deleteById(id: string): Promise<void> {
    const count = await this.db<UserRow>('users').where({ id }).delete();

    if (count === 0) {
      throw new Error(`User not found: ${id}`);
    }
  }

  async existsByEmail(email: string): Promise<boolean> {
    const row = await this.db<UserRow>('users')
      .where({ email: email.toLowerCase().trim() })
      .select('id')
      .first();
    return row !== undefined;
  }
}