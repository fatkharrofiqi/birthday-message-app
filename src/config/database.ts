import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '@/config/env';
import * as messageQueue from '@/db/schema/messageQueue';
import * as users from '@/db/schema/users';

const schema = { ...users, ...messageQueue };

const client = postgres(env.DATABASE_URL);

export const db = drizzle(client, { schema });

export type Database = typeof db;
