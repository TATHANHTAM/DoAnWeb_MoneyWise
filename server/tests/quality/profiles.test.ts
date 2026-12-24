import { expect, it } from 'vitest';
import { account } from './setup';

it('Only public profile fields appear in user and admin responses', async () => {
  const a = await account();
  const admin = await account(true);
  const keys = ['_id', 'email', 'isActive', 'name', 'role'];
  const login = await a.api.post('/api/auth/login').send(a.credentials).expect(200);
  const me = await a.api.get('/api/auth/me').expect(200);
  for (const profile of [a.user, login.body.data.user, me.body.data.user]) {
    expect(Object.keys(profile).sort()).toEqual(keys);
  }
  const users = await admin.api.get('/api/admin/users').expect(200);
  expect(users.body.data).toHaveLength(2);
  for (const row of users.body.data) {
    expect(Object.keys(row).sort()).toEqual([...keys, 'createdAt'].sort());
  }
});
