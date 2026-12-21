import { Pool } from 'pg';

export function getDb() {
  return new Pool();
}
