-- حسابات المناديب: منشئ الحساب (المالك) ويظهر اسمه في الترحيب
ALTER TABLE users ADD COLUMN created_by TEXT REFERENCES users(id);
CREATE INDEX IF NOT EXISTS users_created_by_idx ON users (created_by);
