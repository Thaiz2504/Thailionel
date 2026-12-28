import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync } from 'node:fs';

const db = new PGlite({ extensions: { pgcrypto } });
try {
  for (const file of readdirSync('supabase/migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'));
    console.log(file);
  }
  // db.exec rejects on SQL errors. Only the psql client directive needs removal.
  const sql = readFileSync('tests/db/constraints.sql', 'utf8').replace(/^\\set ON_ERROR_STOP on\r?$/m, '');
  await db.exec(sql);
  console.log('Ràng buộc PostgreSQL đạt trên PGlite.');
} finally {
  await db.close();
}
