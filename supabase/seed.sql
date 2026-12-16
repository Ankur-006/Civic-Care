-- =============================================================================
-- CivicCare Seed Data (Marked is_demo = TRUE where applicable)
-- =============================================================================

INSERT INTO roles (name, display_name, description) VALUES
  ('citizen', 'Citizen', 'Report issues, track complaints, endorse and verify resolutions'),
  ('municipal_officer', 'Municipal Officer', 'Manage assigned complaints, update progress and upload resolution evidence'),
  ('department_admin', 'Department Administrator', 'Manage department officers, SLA rules and assignments'),
  ('super_admin', 'Super Administrator', 'Full platform governance, moderation, audit logs and analytics')
ON CONFLICT (name) DO NOTHING;

INSERT INTO departments (code, name, description, contact_email) VALUES
  ('PWD', 'Public Works Department', 'Roads, potholes, bridges and footpaths', 'pwd@civiccare.demo'),
  ('SAN', 'Sanitation Department', 'Garbage collection, illegal dumping and public cleanliness', 'sanitation@civiccare.demo'),
  ('ELEC', 'Electrical Department', 'Streetlights, public lighting and traffic signal power', 'electrical@civiccare.demo'),
  ('WATER', 'Water Supply Department', 'Water pipelines, leakages and supply pressure', 'water@civiccare.demo'),
  ('DRAIN', 'Municipal Drainage Department', 'Stormwater drains, sewage blockages and waterlogging', 'drainage@civiccare.demo'),
  ('TRAFFIC', 'Traffic & Parks Department', 'Traffic signals, fallen trees and public infrastructure', 'traffic@civiccare.demo')
ON CONFLICT (code) DO NOTHING;

INSERT INTO achievements (code, title, description, badge_icon, points_threshold) VALUES
  ('FIRST_VERIFIED', 'First Verified Report', 'Submitted your first verified civic complaint', 'ShieldCheck', 50),
  ('NEIGHBORHOOD_WATCH', 'Neighborhood Guardian', 'Reached 200 Civic Coins through verified civic action', 'Award', 200),
  ('WATER_SAVER', 'Infrastructure Sentinel', 'Verified 3 municipal resolutions accurately', 'CheckCircle2', 350),
  ('CIVIC_CHAMPION', 'CivicCare Champion', 'Reached 500 Civic Coins in community service', 'Trophy', 500)
ON CONFLICT (code) DO NOTHING;

