import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg7';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  role: text('role').notNull(),
  tenantId: uuid('tenant_id').notNull(),
  createdAt: timestamp('created_at').default(),
});
