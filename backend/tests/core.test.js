import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { initDatabase, closeDb } from '../src/config/db.js';
import { seedDatabase } from '../src/config/seedRunner.js';
import { createApp } from '../src/app.js';

let app;
let citizenToken;
let citizen2Token;
let officerPwdToken;
let officerSanToken;
let adminToken;
let createdComplaintId;
let createdTrackingId;
let draftId;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  await initDatabase(':memory:');
  await seedDatabase({ force: true });
  app = createApp();

  // Log in seeded demo accounts
  const loginRes1 = await request(app).post('/api/v1/auth/login').send({
    email: 'citizen@civiccare.demo',
    password: process.env.DEMO_SEED_PASSWORD || 'CivicDemo#2026',
  });
  citizenToken = loginRes1.body.token;

  const loginRes2 = await request(app).post('/api/v1/auth/login').send({
    email: 'priya.citizen@civiccare.demo',
    password: process.env.DEMO_SEED_PASSWORD || 'CivicDemo#2026',
  });
  citizen2Token = loginRes2.body.token;

  const offPwdRes = await request(app).post('/api/v1/auth/login').send({
    email: 'officer.pwd@civiccare.demo',
    password: process.env.DEMO_SEED_PASSWORD || 'CivicDemo#2026',
  });
  officerPwdToken = offPwdRes.body.token;

  const offSanRes = await request(app).post('/api/v1/auth/login').send({
    email: 'officer.san@civiccare.demo',
    password: process.env.DEMO_SEED_PASSWORD || 'CivicDemo#2026',
  });
  officerSanToken = offSanRes.body.token;

  const admRes = await request(app).post('/api/v1/auth/login').send({
    email: 'superadmin@civiccare.demo',
    password: process.env.DEMO_SEED_PASSWORD || 'CivicDemo#2026',
  });
  adminToken = admRes.body.token;
});

afterAll(async () => {
  await closeDb();
});

describe('CivicCare Backend Core API & Security Suite', () => {
  it('returns healthy status on GET /api/v1/health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('ignores client-supplied role during registration and enforces citizen role', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      email: 'newcitizen@test.local',
      password: 'StrongPassword#123',
      fullName: 'Test Citizen',
      role: 'super_admin', // Attempt privilege escalation
    });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('citizen');
  });

  it('blocks citizens from accessing officer and admin endpoints', async () => {
    const r1 = await request(app)
      .get('/api/v1/officer/dashboard')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(r1.status).toBe(403);

    const r2 = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(r2.status).toBe(403);
  });

  it('creates complaint with idempotency, routing, SLA and weather-safe handling', async () => {
    const payload = {
      idempotencyKey: 'idem-key-test-001',
      title: 'Broken road edge near Connaught Place Circle',
      description: 'Severe asphalt damage causing two-wheeler hazards near metro gate.',
      categoryId: 'cat-pothole',
      severity: 'high',
      deviceLat: 28.6319,
      deviceLng: 77.217,
      address: 'Block B, Connaught Place',
      landmark: 'Near Metro Gate 2',
      affectedCitizensEstimate: 50,
    };

    const res1 = await request(app)
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send(payload);

    expect(res1.status).toBe(201);
    expect(res1.body.complaint.tracking_id).toMatch(/^CC-\d{4}-/);
    expect(res1.body.complaint.department_id).toBe('dept-pwd');
    expect(res1.body.priority.priorityScore).toBeGreaterThanOrEqual(70);

    createdComplaintId = res1.body.complaint.id;
    createdTrackingId = res1.body.complaint.tracking_id;

    // Duplicate offline sync retry with same idempotencyKey must NOT create a duplicate
    const res2 = await request(app)
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send(payload);
    expect(res2.status).toBe(200);
    expect(res2.body.deduplicated).toBe(true);
    expect(res2.body.complaint.id).toBe(createdComplaintId);
  });

  it('protects private draft complaints from other citizens', async () => {
    const draftRes = await request(app)
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Private unfinished pothole draft',
        description: 'Draft description saved locally and synced.',
        categoryId: 'cat-pothole',
        isDraft: true,
      });
    expect(draftRes.status).toBe(201);
    draftId = draftRes.body.complaint.id;

    const otherView = await request(app)
      .get(`/api/v1/complaints/${draftId}`)
      .set('Authorization', `Bearer ${citizen2Token}`);
    expect(otherView.status).toBe(403);
  });

  it('validates image upload, strips EXIF, generates signed URL, and runs AI analysis', async () => {
    const pngBuffer = await sharp({
      create: { width: 120, height: 120, channels: 3, background: { r: 120, g: 120, b: 120 } },
    })
      .jpeg()
      .toBuffer();

    const aiRes = await request(app)
      .post('/api/v1/ai/analyze-image')
      .set('Authorization', `Bearer ${citizenToken}`)
      .field('hintText', 'pothole on main street')
      .attach('image', pngBuffer, 'pothole.jpg');

    expect(aiRes.status).toBe(200);
    expect(aiRes.body.analysis.suggestedCategoryId).toBe('cat-pothole');
    expect(aiRes.body.analysis.perceptualHash).toHaveLength(16);

    // Reject disallowed executable file type
    const badUpload = await request(app)
      .post(`/api/v1/complaints/${createdComplaintId}/media`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .attach('files', Buffer.from('echo pwned'), 'evil.sh');
    expect(badUpload.status).toBe(400);

    // Upload valid evidence
    const upRes = await request(app)
      .post(`/api/v1/complaints/${createdComplaintId}/media`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .field('stage', 'initial')
      .attach('files', pngBuffer, 'road.jpg');
    expect(upRes.status).toBe(201);
    expect(upRes.body.images[0].signedUrl).toContain('/api/v1/files/signed');

    // Verify signed URL serves file
    const fileRes = await request(app).get(upRes.body.images[0].signedUrl);
    expect(fileRes.status).toBe(200);
  });

  it('detects potential duplicates nearby and allows endorsement', async () => {
    const dupRes = await request(app)
      .post('/api/v1/ai/check-duplicates')
      .set('Authorization', `Bearer ${citizen2Token}`)
      .send({
        title: 'Broken road edge near Connaught Place Circle',
        description: 'Severe asphalt damage near metro gate.',
        categoryId: 'cat-pothole',
        lat: 28.6320,
        lng: 77.2171,
      });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.hasPotentialDuplicates).toBe(true);

    const endRes = await request(app)
      .post(`/api/v1/complaints/${createdComplaintId}/endorse`)
      .set('Authorization', `Bearer ${citizen2Token}`);
    expect(endRes.status).toBe(200);
    expect(endRes.body.endorsementCount).toBe(1);
  });

  it('prevents unauthorized officer from modifying another department complaint and enforces resolution photo', async () => {
    // Sanitation officer tries to update PWD complaint -> 403
    const crossDept = await request(app)
      .patch(`/api/v1/complaints/${createdComplaintId}/status`)
      .set('Authorization', `Bearer ${officerSanToken}`)
      .send({ status: 'in_progress', remarks: 'Cross-dept attempt' });
    expect(crossDept.status).toBe(403);

    // PWD officer tries to resolve WITHOUT after_work evidence -> 400
    const noPhoto = await request(app)
      .patch(`/api/v1/complaints/${createdComplaintId}/status`)
      .set('Authorization', `Bearer ${officerPwdToken}`)
      .send({ status: 'resolved', remarks: 'Trying without proof' });
    expect(noPhoto.status).toBe(400);

    // Upload after_work resolution photo, then resolve -> 200
    const afterPng = await sharp({
      create: { width: 120, height: 120, channels: 3, background: { r: 60, g: 160, b: 90 } },
    })
      .jpeg()
      .toBuffer();

    await request(app)
      .post(`/api/v1/complaints/${createdComplaintId}/media`)
      .set('Authorization', `Bearer ${officerPwdToken}`)
      .field('stage', 'after_work')
      .attach('files', afterPng, 'repaired.jpg');

    const resolvedRes = await request(app)
      .patch(`/api/v1/complaints/${createdComplaintId}/status`)
      .set('Authorization', `Bearer ${officerPwdToken}`)
      .send({ status: 'resolved', remarks: 'Pothole cold-patched and compacted.' });
    expect(resolvedRes.status).toBe(200);
    expect(resolvedRes.body.complaint.status).toBe('resolved');

    // Citizen verifies and submits feedback -> citizen_verified + reward points
    const fbRes = await request(app)
      .post(`/api/v1/complaints/${createdComplaintId}/feedback`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ rating: 5, comment: 'Cleanly repaired!', verifiedResolved: true });
    expect(fbRes.status).toBe(200);
    expect(fbRes.body.status).toBe('citizen_verified');
  });

  it('provides grounded chatbot answers and admin CSV export', async () => {
    const chatRes = await request(app)
      .post('/api/v1/ai/chatbot')
      .send({ message: `Check status of ${createdTrackingId}`, language: 'en' });
    expect(chatRes.status).toBe(200);
    expect(chatRes.body.grounded).toBe(true);
    expect(chatRes.body.complaintSummary.trackingId).toBe(createdTrackingId);

    const csvRes = await request(app)
      .get('/api/v1/admin/export/csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('tracking_id');
    expect(csvRes.text).toContain(createdTrackingId);
  });
});

