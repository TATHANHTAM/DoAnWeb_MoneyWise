import { expect, it } from 'vitest';
import { once } from 'node:events';
import { AddressInfo } from 'node:net';
import { account, app } from './setup';
import { getActiveClientCount } from '../../src/services/events';

it('Locking an account closes an already open stream', async () => {
  const a = await account();
  const admin = await account(true);
  const issued = await a.api.post('/api/events/token').expect(200);
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    const stream = await fetch('http://127.0.0.1:' + port + '/api/events', {
      headers: { Authorization: 'Bearer ' + issued.body.data.token },
      signal: AbortSignal.timeout(8000),
    });
    expect(stream.status).toBe(200);
    expect(getActiveClientCount(a.user._id)).toBe(1);
    await admin.api.patch('/api/admin/users/' + a.user._id).send({ isActive: false }).expect(200);
    const frames = await stream.text();
    expect(frames).toContain('event: ready');
    expect(frames).toContain('event: revoked');
    expect(getActiveClientCount(a.user._id)).toBe(0);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
