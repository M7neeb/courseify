// A D1-shaped database in memory (Node's built-in SQLite), so the worker runs unchanged in tests.

import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { D1, D1Statement } from './worker.ts';

type Value = null | number | bigint | string;

export function memoryDb(schema = new URL('./schema.sql', import.meta.url)): D1 {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(schema, 'utf8'));
  const statement = (sql: string, values: Value[] = []): D1Statement & { exec(): unknown } => ({
    bind: (...v: unknown[]) => statement(sql, v.map((x) => (x === undefined ? null : typeof x === 'boolean' ? Number(x) : (x as Value)))),
    first: async <T>() => (db.prepare(sql).get(...values) as T | undefined) ?? null,
    all: async <T>() => ({ results: db.prepare(sql).all(...values) as T[] }),
    run: async () => db.prepare(sql).run(...values),
    exec: () => db.prepare(sql).run(...values)
  });
  return {
    prepare: (sql) => statement(sql),
    batch: async (list) => {
      db.exec('BEGIN');
      try {
        for (const s of list) (s as ReturnType<typeof statement>).exec();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      return [];
    }
  };
}
