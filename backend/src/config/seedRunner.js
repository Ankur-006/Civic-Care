import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { initDatabase, queryOne, execute } from './db.js';
import { env } from './env.js';
import { logger } from './logger.js';

export const DEMO_ACCOUNTS = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    email: 'citizen@civiccare.demo',
    fullName: 'Aarav Sharma (Demo Citizen)',
    role: 'citizen',
    wardId: 'w-01',
    rewardCoins: 320,
    contributionLevel: 'Neighborhood Guardian',
    preferredLanguage: 'en',
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    email: 'priya.citizen@civiccare.demo',
    fullName: 'Priya Banerjee (Demo Citizen)',
    role: 'citizen',
    wardId: 'w-02',
    rewardCoins: 480,
    contributionLevel: 'Civic Champion',
    preferredLanguage: 'bn',
  },
  {
    id: '00000000-0000-4000-8000-000000000201',
    email: 'officer.pwd@civiccare.demo',
    fullName: 'Rajesh Verma (Demo PWD Officer)',
    role: 'municipal_officer',
    wardId: 'w-01',
    departmentId: 'dept-pwd',
    employeeCode: 'MCD-PWD-104',
    designation: 'Junior Engineer (Roads)',
  },
  {
    id: '00000000-0000-4000-8000-000000000202',
    email: 'officer.san@civiccare.demo',
    fullName: 'Sunita Devi (Demo Sanitation Officer)',
    role: 'municipal_officer',
    wardId: 'w-02',
    departmentId: 'dept-san',
    employeeCode: 'MCD-SAN-208',
    designation: 'Sanitation Inspector',
  },
  {
    id: '00000000-0000-4000-8000-000000000301',
    email: 'deptadmin@civiccare.demo',
    fullName: 'Dr. Vikram Mehta (Demo Dept Admin)',
    role: 'department_admin',
    wardId: 'w-01',
    departmentId: 'dept-pwd',
  },
  {
    id: '00000000-0000-4000-8000-000000000401',
    email: 'superadmin@civiccare.demo',
    fullName: 'Ananya Iyer (Demo Super Admin)',
    role: 'super_admin',
    wardId: 'w-01',
  },
];

export async function seedDatabase({ force = false } = {}) {
  await initDatabase();

  const existingRole = await queryOne('SELECT id FROM roles LIMIT 1');
  if (existingRole && !force) {
    return;
  }

  // 1. Roles & Permissions
  const roles = [
    ['role-citizen', 'citizen', 'Citizen', 'Report issues, track complaints, endorse and verify resolutions'],
    ['role-officer', 'municipal_officer', 'Municipal Officer', 'Manage assigned complaints, update progress and upload resolution evidence'],
    ['role-dept-admin', 'department_admin', 'Department Administrator', 'Manage department officers, SLA rules and assignments'],
    ['role-super-admin', 'super_admin', 'Super Administrator', 'Full platform governance, moderation, audit logs and analytics'],
  ];
  for (const [id, name, display, desc] of roles) {
    await execute(
      'INSERT OR IGNORE INTO roles (id, name, display_name, description) VALUES (?, ?, ?, ?)',
      [id, name, display, desc]
    );
  }

  const perms = [
    ['perm-report', 'complaint:create', 'Create civic complaints'],
    ['perm-read-own', 'complaint:read_own', 'View own complaints'],
    ['perm-officer-update', 'complaint:officer_update', 'Update assigned complaints'],
    ['perm-assign', 'complaint:assign', 'Assign and reassign complaints'],
    ['perm-admin', 'admin:manage', 'Manage departments, officers, categories, SLA and audit logs'],
  ];
  for (const [id, code, desc] of perms) {
    await execute('INSERT OR IGNORE INTO permissions (id, code, description) VALUES (?, ?, ?)', [id, code, desc]);
  }

  // 2. Departments
  const departments = [
    ['dept-pwd', 'PWD', 'Public Works Department', 'Roads, potholes, bridges and footpaths', 'pwd@civiccare.demo', '+91-11-2301-1001'],
    ['dept-san', 'SAN', 'Sanitation Department', 'Garbage collection, illegal dumping and public sanitation', 'sanitation@civiccare.demo', '+91-11-2301-1002'],
    ['dept-elec', 'ELEC', 'Electrical Department', 'Streetlights, public lighting and electrical safety', 'electrical@civiccare.demo', '+91-11-2301-1003'],
    ['dept-water', 'WATER', 'Water Supply Department', 'Water pipelines, leakages and distribution', 'water@civiccare.demo', '+91-11-2301-1004'],
    ['dept-drain', 'DRAIN', 'Municipal Drainage Department', 'Stormwater drains, sewage blockages and waterlogging', 'drainage@civiccare.demo', '+91-11-2301-1005'],
    ['dept-traffic', 'TRAFFIC', 'Traffic & Parks Department', 'Traffic signals, fallen trees and civic infrastructure', 'traffic@civiccare.demo', '+91-11-2301-1006'],
  ];
  for (const d of departments) {
    await execute(
      'INSERT OR IGNORE INTO departments (id, code, name, description, contact_email, contact_phone) VALUES (?, ?, ?, ?, ?, ?)',
      d
    );
  }

  // 3. Jurisdictions & Wards (Delhi/NCR sample demonstration grid)
  await execute(
    'INSERT OR IGNORE INTO jurisdictions (id, name, city, state) VALUES (?, ?, ?, ?)',
    ['jur-central', 'Central Municipal Corporation', 'New Delhi', 'Delhi']
  );

  const wards = [
    ['w-01', 'WARD-01', 'Connaught Place & Central', 'jur-central', 28.6315, 77.2167],
    ['w-02', 'WARD-02', 'Karol Bagh West', 'jur-central', 28.6519, 77.1905],
    ['w-03', 'WARD-03', 'Lajpat Nagar South', 'jur-central', 28.5677, 77.2433],
    ['w-04', 'WARD-04', 'Rohini Sector 7', 'jur-central', 28.7041, 77.1025],
    ['w-05', 'WARD-05', 'Dwarka Sub-City', 'jur-central', 28.5921, 77.0460],
  ];
  for (const [id, num, name, jId, lat, lng] of wards) {
    const geo = JSON.stringify({
      type: 'Polygon',
      coordinates: [[
        [lng - 0.015, lat - 0.015],
        [lng + 0.015, lat - 0.015],
        [lng + 0.015, lat + 0.015],
        [lng - 0.015, lat + 0.015],
        [lng - 0.015, lat - 0.015],
      ]],
    });
    await execute(
      'INSERT OR IGNORE INTO wards (id, ward_number, name, jurisdiction_id, center_lat, center_lng, boundary_geojson) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, num, name, jId, lat, lng, geo]
    );
  }

  // 4. All 13 Complaint Categories
  const categories = [
    ['cat-pothole', 'potholes-roads', 'Potholes and damaged roads', 'Road surface cracks, deep potholes, damaged asphalt', 'dept-pwd', 'Construction', 3],
    ['cat-garbage', 'garbage-accumulation', 'Garbage accumulation', 'Uncollected solid waste and overflowing bins', 'dept-san', 'Trash2', 2],
    ['cat-streetlight', 'damaged-streetlights', 'Damaged streetlights', 'Non-functional or broken street lamps', 'dept-elec', 'Lightbulb', 2],
    ['cat-water', 'water-leakage', 'Water leakage', 'Burst water mains, leaking valves and wastage', 'dept-water', 'Droplets', 3],
    ['cat-drainage', 'drainage-blockage', 'Drainage blockage', 'Clogged stormwater drains and overflowing gutters', 'dept-drain', 'Waves', 3],
    ['cat-sewage', 'sewage-problems', 'Sewage problems', 'Open sewage overflow and foul odor hazards', 'dept-drain', 'AlertOctagon', 4],
    ['cat-dumping', 'illegal-dumping', 'Illegal dumping', 'Unauthorized construction debris or hazardous dumping', 'dept-san', 'Ban', 2],
    ['cat-infra', 'public-infrastructure', 'Public infrastructure damage', 'Broken footpaths, railings, benches or public toilets', 'dept-pwd', 'Building2', 2],
    ['cat-traffic', 'traffic-signal', 'Traffic signal malfunction', 'Non-working or erratic traffic lights at intersections', 'dept-traffic', 'TrafficCone', 5],
    ['cat-trees', 'fallen-trees', 'Fallen trees', 'Uprooted trees or heavy branches blocking roads/wires', 'dept-traffic', 'Trees', 4],
    ['cat-waterlogging', 'waterlogging', 'Waterlogging', 'Stagnant rainwater flooding streets and subways', 'dept-drain', 'CloudRain', 4],
    ['cat-sanitation', 'public-sanitation', 'Public sanitation issues', 'Unclean public restrooms and vector-breeding zones', 'dept-san', 'Sparkles', 3],
    ['cat-other', 'other-civic', 'Other civic issues', 'General municipal issues requiring review', 'dept-pwd', 'HelpCircle', 1],
  ];
  for (const c of categories) {
    await execute(
      'INSERT OR IGNORE INTO complaint_categories (id, slug, name, description, default_department_id, icon_name, sensitive_infra_weight) VALUES (?, ?, ?, ?, ?, ?, ?)',
      c
    );
  }

  // 5. SLA Rules (Configurable demo targets)
  const slaDefaults = [
    ['critical', 6],
    ['high', 24],
    ['medium', 72],
    ['low', 168],
  ];
  for (const [catId] of categories) {
    for (const [sev, hrs] of slaDefaults) {
      await execute(
        'INSERT OR IGNORE INTO sla_rules (id, category_id, severity, target_hours, warning_threshold_pct, escalation_role, is_demo_target) VALUES (?, ?, ?, ?, ?, ?, 1)',
        [`sla-${catId}-${sev}`, catId, sev, hrs, 75, sev === 'critical' ? 'super_admin' : 'department_admin']
      );
    }
  }

  // 6. Routing Rules
  for (const [catId, , , , deptId] of categories) {
    await execute(
      'INSERT OR IGNORE INTO routing_rules (id, category_id, ward_id, department_id, priority_boost) VALUES (?, ?, NULL, ?, 0)',
      [`route-${catId}`, catId, deptId]
    );
  }

  // 7. Achievements
  const achievements = [
    ['ach-1', 'FIRST_VERIFIED', 'First Verified Report', 'Submitted your first verified civic complaint', 'ShieldCheck', 50],
    ['ach-2', 'NEIGHBORHOOD_WATCH', 'Neighborhood Guardian', 'Reached 200 Civic Coins through verified civic action', 'Award', 200],
    ['ach-3', 'WATER_SAVER', 'Infrastructure Sentinel', 'Verified 3 municipal resolutions accurately', 'CheckCircle2', 350],
    ['ach-4', 'CIVIC_CHAMPION', 'CivicCare Champion', 'Reached 500 Civic Coins in community service', 'Trophy', 500],
  ];
  for (const a of achievements) {
    await execute(
      'INSERT OR IGNORE INTO achievements (id, code, title, description, badge_icon, points_threshold) VALUES (?, ?, ?, ?, ?, ?)',
      a
    );
  }

  // Skip demo user/complaint seeding in production unless explicitly enabled
  if (env.isProd && process.env.ALLOW_DEMO_SEED !== 'true') {
    logger.info('Seeded core taxonomy in production mode (demo accounts skipped)');
    return;
  }

  const demoPasswordPlain = process.env.DEMO_SEED_PASSWORD || 'CivicDemo#2026';
  const passwordHash = await bcrypt.hash(demoPasswordPlain, 10);

  for (const acc of DEMO_ACCOUNTS) {
    const roleRow = await queryOne('SELECT id FROM roles WHERE name = ?', [acc.role]);
    await execute(
      `INSERT OR IGNORE INTO profiles
       (id, email, password_hash, full_name, role, role_id, ward_id, preferred_language, email_verified, reward_coins, contribution_level, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 1)`,
      [
        acc.id,
        acc.email,
        passwordHash,
        acc.fullName,
        acc.role,
        roleRow?.id || null,
        acc.wardId,
        acc.preferredLanguage || 'en',
        acc.rewardCoins || 0,
        acc.contributionLevel || 'Civic Starter',
      ]
    );

    if (acc.role === 'municipal_officer') {
      await execute(
        `INSERT OR IGNORE INTO officers (id, profile_id, employee_code, department_id, jurisdiction_id, ward_id, designation, active_workload)
         VALUES (?, ?, ?, ?, 'jur-central', ?, ?, 1)`,
        [
          `off-${acc.id.slice(-3)}`,
          acc.id,
          acc.employeeCode,
          acc.departmentId,
          acc.wardId,
          acc.designation,
        ]
      );
    }
  }

  // Demo Complaints across different statuses and wards
  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString();
  const hoursFromNow = (h) => new Date(now + h * 3600 * 1000).toISOString();

  const demoComplaints = [
    {
      id: 'cmp-demo-001',
      tracking_id: 'CC-2026-DEMO01',
      citizen_id: '00000000-0000-4000-8000-000000000101',
      category_id: 'cat-pothole',
      department_id: 'dept-pwd',
      ward_id: 'w-01',
      assigned_officer_id: 'off-201',
      title: 'Deep water-filled pothole near Connaught Place Outer Circle',
      description: 'Large crater on the left lane near Gate 4 causing severe traffic slowdown and two-wheeler skids during evening rush hour.',
      status: 'in_progress',
      severity: 'high',
      priority_score: 84,
      priority_level: 'high',
      device_lat: 28.6328,
      device_lng: 77.2197,
      address: 'Outer Circle, Block M, Connaught Place, New Delhi',
      landmark: 'Near Metro Gate 4',
      endorsement_count: 19,
      sla_due_at: hoursFromNow(14),
      reported_at: hoursAgo(10),
    },
    {
      id: 'cmp-demo-002',
      tracking_id: 'CC-2026-DEMO02',
      citizen_id: '00000000-0000-4000-8000-000000000102',
      category_id: 'cat-garbage',
      department_id: 'dept-san',
      ward_id: 'w-02',
      assigned_officer_id: 'off-202',
      title: 'Overflowing community waste bin outside Karol Bagh market',
      description: 'Municipal dhalao bin has not been cleared for 3 days, leading to foul odor and stray animals blocking the footpath.',
      status: 'resolved',
      severity: 'medium',
      priority_score: 68,
      priority_level: 'medium',
      device_lat: 28.6512,
      device_lng: 77.1912,
      address: 'Ajmal Khan Road, Karol Bagh, New Delhi',
      landmark: 'Opposite Central Park Gate',
      endorsement_count: 12,
      sla_due_at: hoursFromNow(12),
      resolved_at: hoursAgo(2),
      reported_at: hoursAgo(38),
    },
    {
      id: 'cmp-demo-003',
      tracking_id: 'CC-2026-DEMO03',
      citizen_id: '00000000-0000-4000-8000-000000000101',
      category_id: 'cat-traffic',
      department_id: 'dept-traffic',
      ward_id: 'w-01',
      assigned_officer_id: null,
      title: 'Traffic signal completely blacked out at Barakhamba Crossing',
      description: 'All four signal heads are non-functional at a high-speed intersection near the hospital turnoff. Critical safety hazard.',
      status: 'escalated',
      severity: 'critical',
      priority_score: 96,
      priority_level: 'critical',
      requires_human_review: 1,
      device_lat: 28.6299,
      device_lng: 77.2241,
      address: 'Barakhamba Road Junction, New Delhi',
      landmark: 'Near Modern School Crossing',
      endorsement_count: 34,
      sla_due_at: hoursAgo(2),
      reported_at: hoursAgo(9),
    },
    {
      id: 'cmp-demo-004',
      tracking_id: 'CC-2026-DEMO04',
      citizen_id: '00000000-0000-4000-8000-000000000102',
      category_id: 'cat-water',
      department_id: 'dept-water',
      ward_id: 'w-03',
      assigned_officer_id: null,
      title: 'Main supply pipeline leakage wasting clean drinking water',
      description: 'Continuous high-pressure leak from underground valve flooding the service lane in Lajpat Nagar.',
      status: 'acknowledged',
      severity: 'high',
      priority_score: 79,
      priority_level: 'high',
      device_lat: 28.5685,
      device_lng: 77.2412,
      address: 'Central Market Road, Lajpat Nagar II, New Delhi',
      landmark: 'Near Government School Wall',
      endorsement_count: 15,
      sla_due_at: hoursFromNow(18),
      reported_at: hoursAgo(6),
    },
    {
      id: 'cmp-demo-005',
      tracking_id: 'CC-2026-DEMO05',
      citizen_id: '00000000-0000-4000-8000-000000000101',
      category_id: 'cat-streetlight',
      department_id: 'dept-elec',
      ward_id: 'w-04',
      assigned_officer_id: null,
      title: 'Six consecutive LED streetlights non-functional on Sector 7 road',
      description: 'Stretch of 300 meters is completely dark after 6:30 PM creating pedestrian safety issues near metro feeder bus stop.',
      status: 'closed',
      severity: 'medium',
      priority_score: 64,
      priority_level: 'medium',
      device_lat: 28.7051,
      device_lng: 77.1045,
      address: 'Sector 7 Main Road, Rohini, New Delhi',
      landmark: 'Near Metro Pillar 412',
      endorsement_count: 9,
      sla_due_at: hoursAgo(40),
      resolved_at: hoursAgo(48),
      closed_at: hoursAgo(42),
      reported_at: hoursAgo(90),
    },
  ];

  for (const c of demoComplaints) {
    await execute(
      `INSERT OR IGNORE INTO complaints
       (id, tracking_id, citizen_id, category_id, department_id, jurisdiction_id, ward_id, assigned_officer_id,
        title, description, status, severity, priority_score, priority_level, requires_human_review,
        device_lat, device_lng, device_accuracy_m, address, landmark, endorsement_count,
        sla_due_at, estimated_resolution_at, resolved_at, closed_at, is_demo, reported_at, created_at)
       VALUES (?, ?, ?, ?, ?, 'jur-central', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 12.5, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        c.id,
        c.tracking_id,
        c.citizen_id,
        c.category_id,
        c.department_id,
        c.ward_id,
        c.assigned_officer_id,
        c.title,
        c.description,
        c.status,
        c.severity,
        c.priority_score,
        c.priority_level,
        c.requires_human_review || 0,
        c.device_lat,
        c.device_lng,
        c.address,
        c.landmark,
        c.endorsement_count,
        c.sla_due_at,
        c.sla_due_at,
        c.resolved_at || null,
        c.closed_at || null,
        c.reported_at,
        c.reported_at,
      ]
    );

    await execute(
      `INSERT OR IGNORE INTO complaint_status_history (id, complaint_id, from_status, to_status, changed_by, remarks, created_at)
       VALUES (?, ?, NULL, 'submitted', ?, 'Initial demo complaint submission', ?)`,
      [`hist-${c.id}-1`, c.id, c.citizen_id, c.reported_at]
    );

    if (c.status !== 'submitted') {
      await execute(
        `INSERT OR IGNORE INTO complaint_status_history (id, complaint_id, from_status, to_status, changed_by, remarks, created_at)
         VALUES (?, ?, 'submitted', ?, '00000000-0000-4000-8000-000000000301', ?, ?)`,
        [`hist-${c.id}-2`, c.id, c.status, `Demo status transition to ${c.status}`, hoursAgo(3)]
      );
    }
  }

  // Demo escalation for overdue critical complaint
  await execute(
    `INSERT OR IGNORE INTO escalations (id, complaint_id, level, escalated_to_role, reason)
     VALUES ('esc-demo-001', 'cmp-demo-003', 1, 'super_admin', 'SLA target (6h) breached for Critical Traffic Signal malfunction')`
  );

  // Demo feedback for closed complaint
  await execute(
    `INSERT OR IGNORE INTO complaint_feedback (id, complaint_id, citizen_id, rating, comment, verified_resolved)
     VALUES ('fb-demo-001', 'cmp-demo-005', '00000000-0000-4000-8000-000000000101', 5, 'All six streetlights repaired within 42 hours. Great visibility now!', 1)`
  );

  // Demo surveys, announcements, campaigns
  await execute(
    `INSERT OR IGNORE INTO surveys (id, title, description, options, is_demo)
     VALUES ('srv-demo-001', 'Ward Priority Poll: Monsoon Preparedness 2026', 'Which infrastructure upgrade should your ward prioritize before peak rains?', ?, 1)`,
    [JSON.stringify(['Stormwater Drain Desilting', 'Pothole Cold-Mix Patching', 'Solar Backup for Traffic Signals', 'Covered Waste Transfer Bins'])]
  );

  await execute(
    `INSERT OR IGNORE INTO announcements (id, title, body, department_id, priority, is_demo)
     VALUES ('ann-demo-001', 'Demo Advisory: Pre-Monsoon Drainage Desilting Drive', 'Municipal Drainage teams are clearing arterial storm drains across Wards 1–5 this week. Report blocked grates via Capture & Report.', 'dept-drain', 'high', 1)`
  );

  await execute(
    `INSERT OR IGNORE INTO campaigns (id, title, description, ward_id, event_date, participants_count, is_demo)
     VALUES ('camp-demo-001', 'Clean Connaught Walkathon & Zero-Litter Drive', 'Community cleanliness & streetlight audit walk with municipal ward volunteers.', 'w-01', ?, 42, 1)`,
    [hoursFromNow(120)]
  );

  await execute(
    `INSERT OR IGNORE INTO user_achievements (id, user_id, achievement_id) VALUES ('ua-demo-1', '00000000-0000-4000-8000-000000000101', 'ach-1')`
  );
  await execute(
    `INSERT OR IGNORE INTO user_achievements (id, user_id, achievement_id) VALUES ('ua-demo-2', '00000000-0000-4000-8000-000000000101', 'ach-2')`
  );

  logger.info('Seeded CivicCare demonstration dataset');
}

// Allow CLI invocation: node src/config/seedRunner.js
if (process.argv[1] && process.argv[1].endsWith('seedRunner.js')) {
  seedDatabase({ force: true })
    .then(() => {
      console.log('CivicCare seed completed.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

