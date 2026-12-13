import { Pool } from 'pg';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
  primaryProvider: string;
  linkedProviders: string[];
  avatarColor: string;
  createdAt: string;
}

export interface SearchHistoryEntry {
  id: string;
  userId: string;
  query: string;
  mode: string;
  summarySnippet: string;
  sourcesCount: number;
  createdAt: string;
}

export interface BookmarkEntry {
  id: string;
  userId: string;
  title: string;
  url: string;
  domain: string;
  snippet: string;
  query: string;
  savedAt: string;
}

let pool: Pool | null = null;
let schemaPromise: Promise<void> | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_NOT_CONFIGURED');
  }

  if (!pool) {
    const needsSsl =
      connectionString.includes('sslmode=require') ||
      connectionString.includes('neon.tech');

    pool = new Pool({
      connectionString,
      ssl: needsSsl ? { rejectUnauthorized: true } : undefined,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }

  return pool;
}

async function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const db = getPool();
      await db.query(`
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY,
          name VARCHAR(80) NOT NULL,
          email VARCHAR(160) UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          salt TEXT NOT NULL,
          primary_provider VARCHAR(32) NOT NULL DEFAULT 'email',
          linked_providers TEXT[] NOT NULL DEFAULT ARRAY['email']::TEXT[],
          avatar_color VARCHAR(16) NOT NULL DEFAULT '#2563EB',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS search_history (
          id UUID PRIMARY KEY,
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          query VARCHAR(400) NOT NULL,
          mode VARCHAR(32) NOT NULL DEFAULT 'todo',
          summary_snippet TEXT NOT NULL DEFAULT '',
          sources_count INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_search_history_user_created
          ON search_history (user_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS bookmarks (
          id UUID PRIMARY KEY,
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          title VARCHAR(200) NOT NULL,
          url TEXT NOT NULL,
          domain VARCHAR(160) NOT NULL,
          snippet TEXT NOT NULL DEFAULT '',
          query VARCHAR(200) NOT NULL DEFAULT '',
          saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (user_id, url)
        );

        CREATE INDEX IF NOT EXISTS idx_bookmarks_user_saved
          ON bookmarks (user_id, saved_at DESC);
      `);
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

async function queryDb<T extends Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  try {
    await ensureSchema();
    const res = await getPool().query<T>(text, params);
    return res.rows;
  } catch (error) {
    if (error instanceof Error && error.message === 'DATABASE_NOT_CONFIGURED') {
      throw error;
    }
    console.error('PostgreSQL query error:', error);
    throw new Error('DATABASE_QUERY_FAILED', { cause: error });
  }
}

function mapUserRow(row: Record<string, unknown>): StoredUser {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    salt: String(row.salt),
    primaryProvider: String(row.primary_provider),
    linkedProviders: Array.isArray(row.linked_providers)
      ? row.linked_providers.map(String)
      : ['email'],
    avatarColor: String(row.avatar_color),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

function mapHistoryRow(row: Record<string, unknown>): SearchHistoryEntry {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    query: String(row.query),
    mode: String(row.mode),
    summarySnippet: String(row.summary_snippet ?? ''),
    sourcesCount: Number(row.sources_count ?? 0),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

function mapBookmarkRow(row: Record<string, unknown>): BookmarkEntry {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    url: String(row.url),
    domain: String(row.domain),
    snippet: String(row.snippet ?? ''),
    query: String(row.query ?? ''),
    savedAt:
      row.saved_at instanceof Date
        ? row.saved_at.toISOString()
        : String(row.saved_at),
  };
}

export async function findUserByEmail(email: string): Promise<StoredUser | null> {
  const rows = await queryDb(
    `SELECT id, name, email, password_hash, salt, primary_provider, linked_providers, avatar_color, created_at
     FROM users WHERE email = $1 LIMIT 1`,
    [email]
  );
  return rows[0] ? mapUserRow(rows[0]) : null;
}

export async function findUserById(id: string): Promise<StoredUser | null> {
  const rows = await queryDb(
    `SELECT id, name, email, password_hash, salt, primary_provider, linked_providers, avatar_color, created_at
     FROM users WHERE id = $1 LIMIT 1`,
    [id]
  );
  return rows[0] ? mapUserRow(rows[0]) : null;
}

export async function createUser(input: {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
  primaryProvider: string;
  linkedProviders: string[];
  avatarColor: string;
}): Promise<StoredUser | null> {
  const rows = await queryDb(
    `INSERT INTO users (id, name, email, password_hash, salt, primary_provider, linked_providers, avatar_color)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, name, email, password_hash, salt, primary_provider, linked_providers, avatar_color, created_at`,
    [
      input.id,
      input.name,
      input.email,
      input.passwordHash,
      input.salt,
      input.primaryProvider,
      input.linkedProviders,
      input.avatarColor,
    ]
  );
  return rows[0] ? mapUserRow(rows[0]) : null;
}

export async function countUsers(): Promise<number> {
  const rows = await queryDb<{ total: string }>(`SELECT COUNT(*)::text AS total FROM users`);
  return Number(rows[0]?.total ?? 0);
}

export async function updateUserProfile(
  userId: string,
  updates: { name?: string; linkedProviders?: string[] }
): Promise<StoredUser | null> {
  if (updates.name && updates.linkedProviders) {
    const rows = await queryDb(
      `UPDATE users SET name = $2, linked_providers = $3 WHERE id = $1
       RETURNING id, name, email, password_hash, salt, primary_provider, linked_providers, avatar_color, created_at`,
      [userId, updates.name, updates.linkedProviders]
    );
    return rows[0] ? mapUserRow(rows[0]) : null;
  }
  if (updates.name) {
    const rows = await queryDb(
      `UPDATE users SET name = $2 WHERE id = $1
       RETURNING id, name, email, password_hash, salt, primary_provider, linked_providers, avatar_color, created_at`,
      [userId, updates.name]
    );
    return rows[0] ? mapUserRow(rows[0]) : null;
  }
  if (updates.linkedProviders) {
    const rows = await queryDb(
      `UPDATE users SET linked_providers = $2 WHERE id = $1
       RETURNING id, name, email, password_hash, salt, primary_provider, linked_providers, avatar_color, created_at`,
      [userId, updates.linkedProviders]
    );
    return rows[0] ? mapUserRow(rows[0]) : null;
  }
  return findUserById(userId);
}

export async function addSearchHistory(input: {
  id: string;
  userId: string;
  query: string;
  mode: string;
  summarySnippet: string;
  sourcesCount: number;
}): Promise<void> {
  await queryDb(
    `INSERT INTO search_history (id, user_id, query, mode, summary_snippet, sources_count)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      input.id,
      input.userId,
      input.query,
      input.mode,
      input.summarySnippet,
      input.sourcesCount,
    ]
  );

  // Keep latest 100 entries per user
  await queryDb(
    `DELETE FROM search_history
     WHERE user_id = $1
       AND id NOT IN (
         SELECT id FROM search_history
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 100
       )`,
    [input.userId]
  );
}

export async function listSearchHistory(userId: string): Promise<SearchHistoryEntry[]> {
  const rows = await queryDb(
    `SELECT id, user_id, query, mode, summary_snippet, sources_count, created_at
     FROM search_history
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 100`,
    [userId]
  );
  return rows.map(mapHistoryRow);
}

export async function deleteSearchHistoryItem(userId: string, id: string): Promise<void> {
  await queryDb(`DELETE FROM search_history WHERE id = $1 AND user_id = $2`, [id, userId]);
}

export async function clearSearchHistory(userId: string): Promise<void> {
  await queryDb(`DELETE FROM search_history WHERE user_id = $1`, [userId]);
}

export async function listBookmarks(userId: string): Promise<BookmarkEntry[]> {
  const rows = await queryDb(
    `SELECT id, user_id, title, url, domain, snippet, query, saved_at
     FROM bookmarks
     WHERE user_id = $1
     ORDER BY saved_at DESC
     LIMIT 200`,
    [userId]
  );
  return rows.map(mapBookmarkRow);
}

export async function upsertBookmark(input: {
  id: string;
  userId: string;
  title: string;
  url: string;
  domain: string;
  snippet: string;
  query: string;
}): Promise<BookmarkEntry> {
  const rows = await queryDb(
    `INSERT INTO bookmarks (id, user_id, title, url, domain, snippet, query)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (user_id, url) DO UPDATE
       SET title = EXCLUDED.title,
           snippet = EXCLUDED.snippet,
           query = EXCLUDED.query
     RETURNING id, user_id, title, url, domain, snippet, query, saved_at`,
    [
      input.id,
      input.userId,
      input.title,
      input.url,
      input.domain,
      input.snippet,
      input.query,
    ]
  );
  return mapBookmarkRow(rows[0]);
}

export async function deleteBookmark(userId: string, id: string): Promise<void> {
  await queryDb(`DELETE FROM bookmarks WHERE id = $1 AND user_id = $2`, [id, userId]);
}

export async function getUserStats(userId: string): Promise<{ historyCount: number; bookmarksCount: number }> {
  const [histRows, bmRows] = await Promise.all([
    queryDb<{ total: string }>(`SELECT COUNT(*)::text AS total FROM search_history WHERE user_id = $1`, [userId]),
    queryDb<{ total: string }>(`SELECT COUNT(*)::text AS total FROM bookmarks WHERE user_id = $1`, [userId]),
  ]);
  return {
    historyCount: Number(histRows[0]?.total ?? 0),
    bookmarksCount: Number(bmRows[0]?.total ?? 0),
  };
}
