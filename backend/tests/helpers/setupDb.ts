import { beforeAll } from 'vitest';
import { initDb } from '../../src/db';
import { migrate } from '../../src/db/migrate';
import { seed } from '../../src/db/seed';

beforeAll(async () => {
  await initDb();
  await migrate({ skipClose: true });
  await seed({ skipClose: true });
}, 30000);
