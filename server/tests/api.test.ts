import ExcelJS from 'exceljs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { connectDb, disconnectDb } from '../src/db';
import { Budget } from '../src/models/Budget';
import { Category } from '../src/models/Category';
import { Transaction } from '../src/models/Transaction';
import { User } from '../src/models/User';
import { Wallet } from '../src/models/Wallet';
import { seedDatabase } from '../src/seed';
import { getVietnamCurrentMonth, getVietnamToday } from '../src/services/date';
import { resetTransactionSupportCache } from '../src/services/integrity';
import { calculateSummary, getUserSummary } from '../src/services/summary';

const TEST_ADMIN_PW = 'TestAdmin!123';
const TEST_USER_PW = 'TestUser!123';

let replSet: MongoMemoryReplSet;
let app: ReturnType<typeof createApp>;

function extractCookie(setCookie: string[] | string | undefined, name: string): string | undefined {
  if (!setCookie) return undefined;
  const arr = Array.isArray(setCookie) ? setCookie : [setCookie];
  return arr.find((c) => c.startsWith(`${name}=`))?.split(';')[0];
}

function getSetCookieHeaders(res: request.Response): string[] {
  const raw = res.headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

describe('MoneyWise API integration tests', () => {
  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = 'vitest-access-secret-key-only-for-tests-123456';
    process.env.JWT_REFRESH_SECRET = 'vitest-refresh-secret-key-only-for-tests-123456';
    process.env.CLIENT_URL = 'http://localhost:3000';
    process.env.NODE_ENV = 'test';

    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, dbName: 'moneywise' },
    });
    resetTransactionSupportCache();
    await connectDb(replSet.getUri('moneywise'));
    await Promise.all([
      User.init(),
      Wallet.init(),
      Category.init(),
      Transaction.init(),
      Budget.init(),
    ]);
    await seedDatabase({ adminPassword: TEST_ADMIN_PW, userPassword: TEST_USER_PW });
    await seedDatabase({ adminPassword: TEST_ADMIN_PW, userPassword: TEST_USER_PW });
    app = createApp();
  });

  afterAll(async () => {
    await disconnectDb();
    if (replSet) await replSet.stop();
  });

  it('GET /api/health returns 200 without leaking database host', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok', db: 'connected' } });
    expect(JSON.stringify(res.body)).not.toContain('127.0.0.1');
  });

  it('registers USER role only, rotates refresh token atomically, revokes access on logout, and rejects replay', async () => {
    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'New Tester',
      email: 'newtester@moneywise.local',
      password: 'Password!123',
      role: 'ADMIN',
    });
    expect(registerRes.status).toBe(201);
    expect(registerRes.body.data.user.role).toBe('USER');
    expect(registerRes.headers['cache-control']).toBe('no-store');

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Duplicate',
      email: 'newtester@moneywise.local',
      password: 'Password!123',
    });
    expect(dupRes.status).toBe(409);

    const accessCookie1 = extractCookie(registerRes.headers['set-cookie'], 'mw_access')!;
    const refreshCookie1 = extractCookie(registerRes.headers['set-cookie'], 'mw_refresh')!;
    expect(refreshCookie1).toBeTruthy();

    // Concurrent refresh race: exactly one wins (200), loser gets 401 WITHOUT clearing cookies
    const [r1, r2] = await Promise.all([
      request(app).post('/api/auth/refresh').set('Cookie', [refreshCookie1]),
      request(app).post('/api/auth/refresh').set('Cookie', [refreshCookie1]),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 401]);
    const winner = r1.status === 200 ? r1 : r2;
    const loser = r1.status === 401 ? r1 : r2;
    expect(getSetCookieHeaders(loser).some((c) => c.includes('mw_access=;'))).toBe(false);

    const accessCookie2 = extractCookie(winner.headers['set-cookie'], 'mw_access')!;
    const refreshCookie2 = extractCookie(winner.headers['set-cookie'], 'mw_refresh')!;
    expect(refreshCookie2).not.toBe(refreshCookie1);

    // Issue SSE token before logout
    const sseBeforeLogout = await request(app)
      .post('/api/events/token')
      .set('Cookie', [accessCookie2]);
    expect(sseBeforeLogout.status).toBe(200);

    // Logout must bump tokenVersion so pre-logout access & refresh tokens both fail
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', [refreshCookie2, accessCookie2]);
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [accessCookie2]);
    expect(meAfterLogout.status).toBe(401);

    const meOldAfterLogout = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [accessCookie1]);
    expect(meOldAfterLogout.status).toBe(401);

    const afterLogout = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [refreshCookie2]);
    expect(afterLogout.status).toBe(401);
  });

  it('enforces sample math progression, validation parity on POST/PATCH, and Excel export', async () => {
    const month = getVietnamCurrentMonth();
    const today = getVietnamToday();

    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: 'demo@moneywise.local', password: TEST_USER_PW });

    const s0 = await agent.get(`/api/summary?month=${month}`);
    expect(s0.status).toBe(200);
    expect(s0.headers['cache-control']).toBe('no-store');
    expect(s0.body.data.balance).toBe(1_420_000);
    expect(s0.body.data.alerts[0].percent).toBe(80);
    expect(s0.body.data.alerts[0].status).toBe('WARNING');

    const wallets = await agent.get('/api/wallets');
    const categories = await agent.get('/api/categories');
    const walletId = wallets.body.data[0]._id;
    const foodCat = categories.body.data.find((c: { name: string }) => c.name === 'Ăn uống');
    const travelCat = categories.body.data.find((c: { name: string }) => c.name === 'Đi lại');
    const salaryCat = categories.body.data.find((c: { name: string }) => c.name === 'Lương');

    // Cross-field check: EXPENSE transaction with INCOME category must fail 400
    const mismatch = await agent.post('/api/transactions').send({
      walletId,
      categoryId: salaryCat._id,
      type: 'EXPENSE',
      amount: 10_000,
      date: today,
    });
    expect(mismatch.status).toBe(400);

    // Future date & >5y old date must fail 400
    const future = await agent.post('/api/transactions').send({
      walletId,
      categoryId: foodCat._id,
      type: 'EXPENSE',
      amount: 10_000,
      date: '2099-01-01',
    });
    expect(future.status).toBe(400);

    const tooOld = await agent.post('/api/transactions').send({
      walletId,
      categoryId: foodCat._id,
      type: 'EXPENSE',
      amount: 10_000,
      date: '2010-01-01',
    });
    expect(tooOld.status).toBe(400);

    // High-value >= 10.000.000đ requires note >= 5 chars on POST
    const highNoNote = await agent.post('/api/transactions').send({
      walletId,
      categoryId: foodCat._id,
      type: 'EXPENSE',
      amount: 10_000_000,
      date: today,
      note: 'ab',
    });
    expect(highNoNote.status).toBe(400);

    // Budget validation: < 10.000, non-multiple of 1.000, out-of-range month, INCOME category
    expect(
      (await agent.post('/api/budgets').send({ categoryId: travelCat._id, month, limit: 1 })).status
    ).toBe(400);
    expect(
      (await agent.post('/api/budgets').send({ categoryId: travelCat._id, month, limit: 10_500 })).status
    ).toBe(400);
    expect(
      (await agent.post('/api/budgets').send({ categoryId: travelCat._id, month: '2035-01', limit: 50_000 })).status
    ).toBe(400);
    expect(
      (await agent.post('/api/budgets').send({ categoryId: salaryCat._id, month, limit: 200_000 })).status
    ).toBe(400);

    // Duplicate budget must return 409
    expect(
      (await agent.post('/api/budgets').send({ categoryId: foodCat._id, month, limit: 200_000 })).status
    ).toBe(409);

    // Cannot delete wallet or change category type while referenced
    expect((await agent.delete(`/api/wallets/${walletId}`)).status).toBe(409);
    expect((await agent.patch(`/api/categories/${foodCat._id}`).send({ type: 'INCOME' })).status).toBe(409);

    // Add 30.000đ -> 1.390.000đ and 110%
    const addTx = await agent.post('/api/transactions').send({
      walletId,
      categoryId: foodCat._id,
      type: 'EXPENSE',
      amount: 30_000,
      date: today,
      note: '=SUM(1+1)',
    });
    expect(addTx.status).toBe(201);
    const txId = addTx.body.data._id;

    // PATCH merged-state check: raising amount to >= 10M with note < 5 chars? '=SUM(1+1)' has 9 chars,
    // so test clearing note while setting amount >= 10M must fail 400
    const patchHighNoNote = await agent
      .patch(`/api/transactions/${txId}`)
      .send({ amount: 10_000_000, note: 'abc' });
    expect(patchHighNoNote.status).toBe(400);

    const s1 = await agent.get(`/api/summary?month=${month}`);
    expect(s1.body.data.balance).toBe(1_390_000);
    expect(s1.body.data.alerts[0].percent).toBe(110);
    expect(s1.body.data.alerts[0].status).toBe('EXCEEDED');

    // Edit to 20.000đ -> 1.400.000đ and 100%
    const editTx = await agent.patch(`/api/transactions/${txId}`).send({ amount: 20_000 });
    expect(editTx.status).toBe(200);
    const s2 = await agent.get(`/api/summary?month=${month}`);
    expect(s2.body.data.balance).toBe(1_400_000);
    expect(s2.body.data.alerts[0].percent).toBe(100);
    expect(s2.body.data.alerts[0].status).toBe('REACHED');

    // Verify Excel export parses cleanly with owner, month, numeric amount, and sanitized note
    const excelRes = await agent
      .get(`/api/reports/excel?month=${month}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(excelRes.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(excelRes.body);
    const ws = wb.worksheets[0];
    expect(ws.getCell('B2').value).toBe(month);
    expect(String(ws.getCell('B3').value)).toContain('demo@moneywise.local');
    expect(ws.getCell('B6').value).toBe(1_400_000);
    const notes: string[] = [];
    ws.eachRow((row, rowNumber) => {
      if (rowNumber >= 9) {
        expect(typeof row.getCell(5).value).toBe('number');
        notes.push(String(row.getCell(6).value));
      }
    });
    expect(notes.some((n) => n === "'=SUM(1+1)")).toBe(true);

    // Delete -> back to 1.420.000đ and 80%
    const delTx = await agent.delete(`/api/transactions/${txId}`);
    expect(delTx.status).toBe(204);
    const s3 = await agent.get(`/api/summary?month=${month}`);
    expect(s3.body.data.balance).toBe(1_420_000);
    expect(s3.body.data.alerts[0].percent).toBe(80);
  });

  it('prevents pre-lock session resurrection after ADMIN lock & unlock (MW-02)', async () => {
    const demoAgent = request.agent(app);
    const adminAgent = request.agent(app);
    await demoAgent.post('/api/auth/login').send({ email: 'demo@moneywise.local', password: TEST_USER_PW });
    await adminAgent.post('/api/auth/login').send({ email: 'admin@moneywise.local', password: TEST_ADMIN_PW });

    const otherLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'other@moneywise.local', password: TEST_USER_PW });
    expect(otherLogin.status).toBe(200);
    const preLockAccess = extractCookie(otherLogin.headers['set-cookie'], 'mw_access')!;
    const preLockRefresh = extractCookie(otherLogin.headers['set-cookie'], 'mw_refresh')!;

    const preLockSseTokenRes = await request(app)
      .post('/api/events/token')
      .set('Cookie', [preLockAccess]);
    expect(preLockSseTokenRes.status).toBe(200);
    const preLockSseToken = preLockSseTokenRes.body.data.token as string;

    const otherTxList = await request(app)
      .get('/api/transactions')
      .set('Cookie', [preLockAccess]);
    const otherTxId = otherTxList.body.data[0]._id;

    // Cross-account read/patch/delete must return 404
    expect((await demoAgent.get(`/api/transactions/${otherTxId}`)).status).toBe(404);
    expect((await demoAgent.patch(`/api/transactions/${otherTxId}`).send({ amount: 1 })).status).toBe(404);
    expect((await demoAgent.delete(`/api/transactions/${otherTxId}`)).status).toBe(404);

    // USER cannot access admin routes
    expect((await demoAgent.get('/api/admin/users')).status).toBe(403);

    // ADMIN lists safe user fields only (no passwordHash / refreshHash / tokenVersion)
    const usersRes = await adminAgent.get('/api/admin/users');
    expect(usersRes.status).toBe(200);
    const otherUser = usersRes.body.data.find((u: { email: string }) => u.email === 'other@moneywise.local');
    expect(otherUser).toBeTruthy();
    expect(otherUser.passwordHash).toBeUndefined();
    expect(otherUser.refreshHash).toBeUndefined();
    expect(otherUser.tokenVersion).toBeUndefined();

    // Lock -> /me 403, refresh 401, SSE 403
    expect(
      (await adminAgent.patch(`/api/admin/users/${otherUser._id}`).send({ isActive: false })).status
    ).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Cookie', [preLockAccess])).status).toBe(403);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', [preLockRefresh])).status).toBe(401);
    expect(
      (await request(app).get('/api/events').set('Authorization', `Bearer ${preLockSseToken}`)).status
    ).toBe(403);

    // Unlock -> pre-lock access, refresh, AND SSE tokens MUST stay rejected!
    expect(
      (await adminAgent.patch(`/api/admin/users/${otherUser._id}`).send({ isActive: true })).status
    ).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Cookie', [preLockAccess])).status).toBe(401);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', [preLockRefresh])).status).toBe(401);
    expect(
      (await request(app).get('/api/events').set('Authorization', `Bearer ${preLockSseToken}`)).status
    ).toBe(401);

    // Fresh login after unlock MUST succeed
    const freshLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'other@moneywise.local', password: TEST_USER_PW });
    expect(freshLogin.status).toBe(200);
    const freshAccess = extractCookie(freshLogin.headers['set-cookie'], 'mw_access')!;
    expect((await request(app).get('/api/auth/me').set('Cookie', [freshAccess])).status).toBe(200);
  });

  it('maintains relational integrity under concurrent write races (MW-07)', async () => {
    const today = getVietnamToday();
    const month = getVietnamCurrentMonth();
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({
      name: 'Race Tester',
      email: 'race@moneywise.local',
      password: 'Password!123',
    });

    // Race 1: createTransaction vs deleteWallet
    const wRes = await agent.post('/api/wallets').send({ name: 'Ví Race', initialBalance: 0 });
    const cRes = await agent.post('/api/categories').send({ name: 'Chi Race', type: 'EXPENSE' });
    const walletId = wRes.body.data._id;
    const catId = cRes.body.data._id;

    const [txRace, delWalletRace] = await Promise.all([
      agent.post('/api/transactions').send({
        walletId,
        categoryId: catId,
        type: 'EXPENSE',
        amount: 10_000,
        date: today,
      }),
      agent.delete(`/api/wallets/${walletId}`),
    ]);
    // Either tx succeeded and delete failed (409), or delete succeeded and tx failed (404)
    expect([
      txRace.status === 201 && delWalletRace.status === 409,
      txRace.status === 404 && delWalletRace.status === 204,
    ]).toContain(true);
    const txCountAfterWalletRace = await Transaction.countDocuments({ walletId });
    const walletExists = await Wallet.exists({ _id: walletId });
    if (txCountAfterWalletRace > 0) {
      expect(Boolean(walletExists)).toBe(true);
    }

    // Race 2: createBudget vs change category type to INCOME
    const c2Res = await agent.post('/api/categories').send({ name: 'Chi Race 2', type: 'EXPENSE' });
    const cat2Id = c2Res.body.data._id;
    const [bRace, chgTypeRace] = await Promise.all([
      agent.post('/api/budgets').send({ categoryId: cat2Id, month, limit: 100_000 }),
      agent.patch(`/api/categories/${cat2Id}`).send({ type: 'INCOME' }),
    ]);
    expect([
      bRace.status === 201 && chgTypeRace.status === 409,
      bRace.status === 400 && chgTypeRace.status === 200,
    ]).toContain(true);
    const bCount = await Budget.countDocuments({ categoryId: cat2Id });
    const cat2Doc = await Category.findById(cat2Id).lean();
    if (bCount > 0) {
      expect(cat2Doc?.type).toBe('EXPENSE');
    }

    // Race 3: concurrent duplicate createBudget on same category + month
    const c3Res = await agent.post('/api/categories').send({ name: 'Chi Race 3', type: 'EXPENSE' });
    const cat3Id = c3Res.body.data._id;
    const [dupA, dupB] = await Promise.all([
      agent.post('/api/budgets').send({ categoryId: cat3Id, month, limit: 100_000 }),
      agent.post('/api/budgets').send({ categoryId: cat3Id, month, limit: 150_000 }),
    ]);
    expect([dupA.status, dupB.status].sort((a, b) => a - b)).toEqual([201, 409]);
    expect(await Budget.countDocuments({ categoryId: cat3Id, month })).toBe(1);
  });

  it('matches aggregate getUserSummary output with pure calculateSummary (MW-09)', async () => {
    const month = getVietnamCurrentMonth();
    const demo = await User.findOne({ email: 'demo@moneywise.local' }).lean();
    expect(demo).toBeTruthy();
    const uid = String(demo!._id);

    const [aggResult, wallets, txs, budgets, cats] = await Promise.all([
      getUserSummary(uid, month),
      Wallet.find({ userId: demo!._id }).lean(),
      Transaction.find({ userId: demo!._id }).lean(),
      Budget.find({ userId: demo!._id, month }).lean(),
      Category.find({ userId: demo!._id }).lean(),
    ]);

    const pureResult = calculateSummary({
      month,
      wallets: wallets.map((w) => ({ initialBalance: w.initialBalance })),
      allTransactions: txs.map((t) => ({
        categoryId: String(t.categoryId),
        type: t.type,
        amount: t.amount,
        date: t.date,
      })),
      monthBudgets: budgets.map((b) => ({
        _id: String(b._id),
        categoryId: String(b.categoryId),
        month: b.month,
        limit: b.limit,
      })),
      categories: cats.map((c) => ({
        _id: String(c._id),
        name: c.name,
        type: c.type,
      })),
    });

    expect(aggResult).toEqual(pureResult);
  });

  it('issues SSE token and rejects SSE connection without Bearer header', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: 'demo@moneywise.local', password: TEST_USER_PW });

    const tokenRes = await agent.post('/api/events/token');
    expect(tokenRes.status).toBe(200);
    expect(typeof tokenRes.body.data.token).toBe('string');

    // URL query token must be rejected
    const queryAttempt = await request(app).get(`/api/events?token=${tokenRes.body.data.token}`);
    expect(queryAttempt.status).toBe(401);
  });

  it('allows loopback dev origins and rejects untrusted external origins', async () => {
    const loopbackRes = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'http://127.0.0.1:3000')
      .send({ email: 'demo@moneywise.local', password: TEST_USER_PW });
    expect(loopbackRes.status).toBe(200);

    const evilRes = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'demo@moneywise.local', password: TEST_USER_PW });
    expect(evilRes.status).toBe(403);
    expect(evilRes.body.error.code).toBe('INVALID_ORIGIN');
  });
});
