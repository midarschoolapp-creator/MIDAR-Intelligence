import { getDb } from './client';
export const audit = {
  log: async (action: string) => {
    console.log(`audit: ${action}`);
  },
B