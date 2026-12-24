import assert from 'node:assert/strict';
const url = new URL(process.argv[2]);
assert(url.protocol === 'https:' && url.href === url.origin + '/', 'Pass an HTTPS origin only');
async function check(path, status = 200) {
  const res = await fetch(new URL(path, url), {redirect:'manual', signal:AbortSignal.timeout(90000)});
  console.log(path, res.status);
  assert.equal(res.status, status);
  return res;
}
assert.deepEqual(await (await check('/api/health')).json(), {data:{status:'ok',db:'connected'}});
await check('/api/auth/me', 401);
console.log('Smoke OK');
