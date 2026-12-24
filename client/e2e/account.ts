import { randomUUID } from 'node:crypto';
import { expect, type APIRequestContext } from '@playwright/test';

export async function register(api: APIRequestContext) {
  const email = randomUUID() + '@example.test';
  const res = await api.post('/api/auth/register', {
    data: { name: 'QA MoneyWise', email, password: randomUUID() + 'Aa1!' },
  });
  expect(res.status()).toBe(201);
  expect((await res.json()).data.user.role).toBe('USER');
  return email;
}
