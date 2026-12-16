-- =============================================================================
-- CivicCare Row Level Security (RLS) Policies
-- Enforces strict access control at the database layer in Supabase/PostgreSQL.
-- =============================================================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_endorsements ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE reward_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper function to inspect current user's role from profiles
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE auth_user_id = auth.uid() LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Profiles: users can view & update their own profile; admins can view all
CREATE POLICY "Users view own profile" ON profiles
  FOR SELECT USING (auth_user_id = auth.uid() OR public.current_user_role() IN ('department_admin', 'super_admin'));

CREATE POLICY "Users update own profile" ON profiles
  FOR UPDATE USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid() AND role = (SELECT p.role FROM profiles p WHERE p.auth_user_id = auth.uid()));

-- Complaints: public non-draft non-anonymous sensitive info handled via public view,
-- citizens can view their own complaints and public submitted complaints
CREATE POLICY "Citizens view own or public complaints" ON complaints
  FOR SELECT USING (
    citizen_id IN (SELECT id FROM profiles WHERE auth_user_id = auth.uid())
    OR (status <> 'draft' AND is_anonymous = FALSE)
    OR public.current_user_role() IN ('department_admin', 'super_admin')
    OR assigned_officer_id IN (
      SELECT o.id FROM officers o JOIN profiles p ON o.profile_id = p.id WHERE p.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "Citizens create own complaints" ON complaints
  FOR INSERT WITH CHECK (
    citizen_id IN (SELECT id FROM profiles WHERE auth_user_id = auth.uid())
  );

CREATE POLICY "Authorized updates on complaints" ON complaints
  FOR UPDATE USING (
    citizen_id IN (SELECT id FROM profiles WHERE auth_user_id = auth.uid())
    OR assigned_officer_id IN (
      SELECT o.id FROM officers o JOIN profiles p ON o.profile_id = p.id WHERE p.auth_user_id = auth.uid()
    )
    OR public.current_user_role() IN ('department_admin', 'super_admin')
  );

-- Notifications: strictly private to owner
CREATE POLICY "Users view own notifications" ON notifications
  FOR SELECT USING (user_id IN (SELECT id FROM profiles WHERE auth_user_id = auth.uid()));

CREATE POLICY "Users update own notifications" ON notifications
  FOR UPDATE USING (user_id IN (SELECT id FROM profiles WHERE auth_user_id = auth.uid()));

-- Reward transactions: private to owner or super_admin
CREATE POLICY "Users view own rewards" ON reward_transactions
  FOR SELECT USING (
    user_id IN (SELECT id FROM profiles WHERE auth_user_id = auth.uid())
    OR public.current_user_role() = 'super_admin'
  );

-- Audit logs: admin only
CREATE POLICY "Admins view audit logs" ON audit_logs
  FOR SELECT USING (public.current_user_role() IN ('department_admin', 'super_admin'));

