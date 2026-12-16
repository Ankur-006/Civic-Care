import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { initDatabase, closeDb } from '../src/config/db.js';
import { seedDatabase } from '../src/config/seedRunner.js';
import { createApp } from '../src/app.js';

let app;
let citizenToken;
let officerPwdToken;
let adminToken;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  await initDatabase(':memory:');
  await seedDatabase({ force: true });
  app = createApp();

  const pw = process.env.DEMO_SEED_PASSWORD || 'CivicDemo#2026';
  citizenToken = (await request(app).post('/api/v1/auth/login').send({ email: 'citizen@civiccare.demo', password: pw })).body.token;
  officerPwdToken = (await request(app).post('/api/v1/auth/login').send({ email: 'officer.pwd@civiccare.demo', password: pw })).body.token;
  adminToken = (await request(app).post('/api/v1/auth/login').send({ email: 'superadmin@civiccare.demo', password: pw })).body.token;
});

afterAll(async () => {
  await closeDb();
});

describe('Complaint Lifecycle & Tracking Regression Suite', () => {
  it('supports full lifecycle: submitted -> acknowledged -> assigned -> in_progress -> resolved -> reopened', async () => {
    // 1. Citizen creates complaint in manual-review category ('cat-other' -> starts in 'under_review' or 'submitted')
    const createRes = await request(app)
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Damaged pedestrian railing near Civic Center',
        description: 'Metal guard railing bent onto sidewalk creating pedestrian hazard.',
        categoryId: 'cat-other',
        severity: 'high',
        deviceLat: 28.6315,
        deviceLng: 77.2167,
        address: 'Minto Road, New Delhi',
      });
    expect(createRes.status).toBe(201);
    const id = createRes.body.complaint.id;
    const trackingId = createRes.body.complaint.tracking_id;

    // 2. Fetch by tracking ID (including lowercase) and by UUID
    const byTrack = await request(app).get(`/api/v1/complaints/${trackingId.toLowerCase()}`);
    expect(byTrack.status).toBe(200);
    expect(byTrack.body.complaint.id).toBe(id);

    const byUuid = await request(app).get(`/api/v1/complaints/${id}`);
    expect(byUuid.status).toBe(200);
    expect(byUuid.body.complaint.tracking_id).toBe(trackingId);

    // 3. Admin acknowledges
    const ackRes = await request(app)
      .patch(`/api/v1/complaints/${id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'acknowledged', remarks: 'Verified and queued for PWD.' });
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.complaint.status).toBe('acknowledged');

    // 4. Admin assigns to PWD department and PWD officer
    const assignRes = await request(app)
      .post(`/api/v1/admin/complaints/${id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ departmentId: 'dept-pwd', officerId: 'off-201', notes: 'Assigned to Ward 1 engineer.' });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.complaint.status).toBe('assigned');

    // 5. Officer moves to in_progress
    const progRes = await request(app)
      .patch(`/api/v1/complaints/${id}/status`)
      .set('Authorization', `Bearer ${officerPwdToken}`)
      .send({ status: 'in_progress', remarks: 'Welding team dispatched to site.' });
    expect(progRes.status).toBe(200);
    expect(progRes.body.complaint.status).toBe('in_progress');

    // 6. Officer uploads after_work photo and resolves
    const afterImg = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 40, g: 180, b: 120 } },
    })
      .jpeg()
      .toBuffer();

    await request(app)
      .post(`/api/v1/complaints/${id}/media`)
      .set('Authorization', `Bearer ${officerPwdToken}`)
      .field('stage', 'after_work')
      .attach('files', afterImg, 'fixed.jpg');

    const resolvedRes = await request(app)
      .patch(`/api/v1/complaints/${id}/status`)
      .set('Authorization', `Bearer ${officerPwdToken}`)
      .send({ status: 'resolved', remarks: 'Railing straightened, welded and painted.' });
    expect(resolvedRes.status).toBe(200);
    expect(resolvedRes.body.complaint.status).toBe('resolved');
    expect(resolvedRes.body.complaint.resolved_at).toBeTruthy();

    // Verify View & Track payload includes images, history, remarks and resolved_at
    const trackResolved = await request(app).get(`/api/v1/complaints/${trackingId}`);
    expect(trackResolved.status).toBe(200);
    expect(trackResolved.body.complaint.images.length).toBe(1);
    expect(trackResolved.body.complaint.images[0].stage).toBe('after_work');
    expect(trackResolved.body.complaint.history.length).toBeGreaterThanOrEqual(5);

    // 7. Citizen reopens complaint because fix was incomplete
    const reopenRes = await request(app)
      .post(`/api/v1/complaints/${id}/feedback`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ rating: 2, comment: 'Base bolts are still loose.', verifiedResolved: false });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.status).toBe('reopened');

    const trackReopened = await request(app).get(`/api/v1/complaints/${trackingId}`);
    expect(trackReopened.body.complaint.status).toBe('reopened');
  });

  it('returns 404 for unknown tracking ID and enforces role-based status authorization', async () => {
    const missing = await request(app).get('/api/v1/complaints/CC-2026-NOTFOUND');
    expect(missing.status).toBe(404);

    // Citizen cannot mark any complaint as resolved
    const unauth = await request(app)
      .patch('/api/v1/complaints/cmp-demo-001/status')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ status: 'resolved', remarks: 'Citizen attempt' });
    expect(unauth.status).toBe(403);
  });
});
