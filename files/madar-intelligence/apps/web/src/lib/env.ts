/** قراءة أسرار البيئة. لا توضع أي مفاتيح في الكود. */
export function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV !== 'production') return 'dev-only-insecure-secret-change-me';
  throw new Error('AUTH_SECRET is required');
}
