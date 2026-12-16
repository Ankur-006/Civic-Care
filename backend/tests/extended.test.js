import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { initDatabase, execute, closeDb } from '../src/config/db.js';
import { seedDatabase } from '../src/config/seedRunner.js';
import { createApp } from '../src/app.js';

let app;
let citizenToken;
let adminToken;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  await initDatabase(':memory:');
  await seedDatabase({ force: true });
  app = createApp();

  const cRes = await request(app).post('/api/v1/auth/login').send({
    email: 'citizen@civiccare.demo',
    password: process.env.DEMO_SEED_PASSWORD || 'CivicDemo#2026',
  });
  citizenToken = cRes.body.token;

  const aRes = await request(app).post('/api/v1/auth/login').send({
    email: 'superadmin@civiccare.demo',
    password: process.env.DEMO_SEED_PASSWORD || 'CivicDemo#2026',
  });
  adminToken = aRes.body.token;
});

afterAll(async () => {
  await closeDb();
});

describe('CivicCare Extended Flows: SLA Escalation, Community, Recovery & Analytics', () => {
  it('supports password recovery and reset workflow', async () => {
    await request(app).post('/api/v1/auth/register').send({
      email: 'recover@test.local',
      password: 'OldPassword#123',
      fullName: 'Recover User',
    });

    const recRes = await request(app)
      .post('/api/v1/auth/recover-password')
      .send({ email: 'recover@test.local' });
    expect(recRes.status).toBe(200);
    expect(recRes.body.resetTokenDevPreview).toBeTruthy();

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: recRes.body.resetTokenDevPreview,
      newPassword: 'NewPassword#456',
    });
    expect(resetRes.status).toBe(200);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'recover@test.local',
      password: 'NewPassword#456',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeTruthy();
  });

  it('escalates overdue complaints during SLA sweep', async () => {
    const cmpRes = await request(app)
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Overdue street drainage blockage',
        description: 'Drainage blocked for days near central market.',
        categoryId: 'cat-drainage',
        severity: 'high',
      });
    const cmpId = cmpRes.body.complaint.id;

    // Force SLA deadline into the past to verify escalation sweep
    await execute(
      "UPDATE complaints SET sla_due_at = datetime('now', '-5 hours') WHERE id = ?",
      [cmpId]
    );

    const sweepRes = await request(app)
      .post('/api/v1/admin/escalations/sweep')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sweepRes.status).toBe(200);
    expect(sweepRes.body.escalatedCount).toBeGreaterThanOrEqual(1);

    const checkRes = await request(app).get(`/api/v1/complaints/${cmpId}`);
    expect(checkRes.body.complaint.status).toBe('escalated');
  });

  it('supports community surveys, campaigns, leaderboard and predictive analytics', async () => {
    const hubRes = await request(app).get('/api/v1/community');
    expect(hubRes.status).toBe(200);
    expect(hubRes.body.surveys.length).toBeGreaterThan(0);

    const voteRes = await request(app)
      .post(`/api/v1/community/surveys/${hubRes.body.surveys[0].id}/vote`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ selectedOption: hubRes.body.surveys[0].options[0] });
    expect(voteRes.status).toBe(200);

    const lbRes = await request(app)
      .get('/api/v1/gamification/leaderboard')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard.length).toBeGreaterThan(0);
    expect(lbRes.body.myRewards.coins).toBeGreaterThan(0);

    const predRes = await request(app).get('/api/v1/ai/predictive-analytics');
    expect(predRes.status).toBe(200);
    expect(predRes.body.isPrediction).toBe(true);
  });
});

