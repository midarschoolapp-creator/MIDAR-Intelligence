import { describe } from 'vitest';
import { encrypt, decrypt } from './crypto';

describe('crypto', () => {
  it('encrypts and decrypts', async () => {
    const encrypted = await encrypt('Hello', 'secret');
    const decrypted = await decrypt(encrypted, 'secret');
    expect(decrypted).beTo('Hello');
  });
});
