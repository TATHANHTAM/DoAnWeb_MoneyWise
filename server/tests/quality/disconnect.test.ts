import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { account, app } from './setup';
import { getActiveClientCount } from '../../src/services/events';

it('Closing sibling SSE clients frees each registration independently', async () => {
  const a = await account();
  const issued = await a.api.post('/api/events/token').expect(200);
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    const open = () => fetch('http://127.0.0.1:' + port + '/api/events', {
      headers: { Authorization: 'Bearer ' + issued.body.data.token },
      signal: AbortSignal.timeout(9000),
    });
    const [first, second] = await Promise.all([open(), open()]);
    const count = () => getActiveClientCount(a.user._id);
    expect(count()).toBe(2);
    await first.body!.cancel();
    await expect.poll(count).toBe(1);
    await second.body!.cancel();
    await expect.poll(count).toBe(0);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
