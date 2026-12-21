CREATE TABLE if not exists "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" text NOT NULL UNIQUE,
  "role" text NOT NULL,
  "tenant_id" uuid NOT NULL, 
  "created_at" timestamp DEFAULT current_timestamp()
);
