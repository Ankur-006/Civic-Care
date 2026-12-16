import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError());
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ForbiddenError(
          `Role '${req.user.role}' is not authorized to access this resource`
        )
      );
    }
    return next();
  };
}

/**
 * Verifies that a municipal officer only acts on complaints within their assigned
 * department/ward or directly assigned to them. Admins bypass this restriction.
 */
export function ensureOfficerComplaintAccess(user, complaint) {
  if (!user) throw new UnauthorizedError();
  if (user.role === 'super_admin') return true;
  if (user.role === 'department_admin') {
    if (user.officer?.departmentId && complaint.department_id !== user.officer.departmentId) {
      throw new ForbiddenError('Complaint belongs to another department');
    }
    return true;
  }
  if (user.role === 'municipal_officer') {
    if (!user.officer) {
      throw new ForbiddenError('Officer profile not linked');
    }
    const sameOfficer = complaint.assigned_officer_id === user.officer.id;
    const sameDept = complaint.department_id === user.officer.departmentId;
    const sameWard = !user.officer.wardId || !complaint.ward_id || complaint.ward_id === user.officer.wardId;
    if (!sameOfficer && !(sameDept && sameWard && !complaint.assigned_officer_id)) {
      throw new ForbiddenError('Complaint is outside your authorized jurisdiction or assigned to another officer');
    }
    return true;
  }
  throw new ForbiddenError();
}

