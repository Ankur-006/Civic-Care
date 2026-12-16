-- =============================================================================
-- Spatial Indexes, Performance Indexes & Helper Functions
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_category ON complaints(category_id);
CREATE INDEX IF NOT EXISTS idx_complaints_department ON complaints(department_id);
CREATE INDEX IF NOT EXISTS idx_complaints_ward ON complaints(ward_id);
CREATE INDEX IF NOT EXISTS idx_complaints_citizen ON complaints(citizen_id);
CREATE INDEX IF NOT EXISTS idx_complaints_officer ON complaints(assigned_officer_id);
CREATE INDEX IF NOT EXISTS idx_complaints_priority ON complaints(priority_score DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON complaints(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_location_gist ON complaints USING GIST(location_point);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaint_images_hash ON complaint_images(perceptual_hash);

-- Automatically populate PostGIS geography point from verified/device coordinates
CREATE OR REPLACE FUNCTION sync_complaint_location_point()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.verified_lat IS NOT NULL AND NEW.verified_lng IS NOT NULL THEN
    NEW.location_point := ST_SetSRID(ST_MakePoint(NEW.verified_lng, NEW.verified_lat), 4326)::geography;
  ELSIF NEW.device_lat IS NOT NULL AND NEW.device_lng IS NOT NULL THEN
    NEW.location_point := ST_SetSRID(ST_MakePoint(NEW.device_lng, NEW.device_lat), 4326)::geography;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_complaint_location ON complaints;
CREATE TRIGGER trg_sync_complaint_location
  BEFORE INSERT OR UPDATE ON complaints
  FOR EACH ROW EXECUTE FUNCTION sync_complaint_location_point();

