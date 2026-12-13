import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { Client } from 'pg';
import { PrismaClient } from '../../src/generated/prisma/client';

const MIGRATIONS_DIR = join(__dirname, '..', '..', 'prisma', 'migrations');
const SCHEMA_PREFIX = 'it_';
// A crashed run leaves its schema behind. Schemas older than this are dropped
// by the next run.
const STALE_AFTER_MS = 60 * 60 * 1000;

export interface TestDatabase {
  /** A real Prisma client whose tables live in a private, empty schema. */
  prisma: PrismaClient;
  schema: string;
  /** Disconnects and drops the private schema. */
  close(): Promise<void>;
}

function connectionString(): string {
  const url = process.env['TEST_DATABASE_URL'] ?? process.env['DATABASE_URL'];
  if (!url) {
    throw new Error(
      'Set DATABASE_URL (or TEST_DATABASE_URL) to run the integration tests',
    );
  }
  return url;
}

async function withClient<T>(run: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: connectionString() });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

async function dropStaleSchemas(client: Client): Promise<void> {
  const { rows } = await client.query<{ schema_name: string }>(
    `SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE $1`,
    [`${SCHEMA_PREFIX}%`],
  );
  for (const { schema_name } of rows) {
    const createdAt = Number(schema_name.split('_')[1]);
    if (Number.isFinite(createdAt) && Date.now() - createdAt > STALE_AFTER_MS) {
      await client.query(`DROP SCHEMA IF EXISTS "${schema_name}" CASCADE`);
    }
  }
}

/**
 * A real PostgreSQL database for one test file, without touching your data.
 *
 * It creates a new schema (`it_<time>_<random>`) in the database that
 * DATABASE_URL points at, applies every migration from `prisma/migrations` into
 * it, and returns a client that only sees that schema. The seed and the data you
 * use for development in the `public` schema are never read or changed.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const schema = `${SCHEMA_PREFIX}${Date.now()}_${randomBytes(4).toString('hex')}`;

  await withClient(async (client) => {
    await dropStaleSchemas(client);
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    const migrations = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const name of migrations) {
      // The simple query protocol runs a whole file with many statements.
      await client.query(
        readFileSync(join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8'),
      );
    }
  });

  const prisma = new PrismaClient({
    // `schema` makes Prisma qualify the SQL it generates. Hand-written SQL
    // (`$queryRaw`, such as the row lock) is not qualified, so the connection
    // also gets a search_path. Without it that SQL would silently run against
    // the `public` schema and test nothing.
    adapter: new PrismaPg(
      {
        connectionString: connectionString(),
        options: `-c search_path=${schema}`,
      },
      { schema },
    ),
  });

  return {
    prisma,
    schema,
    async close() {
      await prisma.$disconnect();
      await withClient((client) =>
        client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`),
      );
    },
  };
}
