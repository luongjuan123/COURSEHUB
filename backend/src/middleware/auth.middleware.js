/**
 * Authentication & Role-Based Access Control middleware stubs (Owned by TV2).
 * Must follow docs/api-contract.md:
 *   - Authorization: Bearer <JWT>
 *   - Roles: STUDENT | INSTRUCTOR
 */

function requireAuth(req, res, next) {
  // TODO (TV2): Verify Bearer JWT from req.headers.authorization using process.env.JWT_SECRET
  // Attach decoded { id, email, full_name, role } to req.user
  return res.status(401).json({
    error: 'UNAUTHORIZED',
    message: 'Authentication middleware not implemented yet (TV2 TODO)',
  });
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Insufficient permissions for this action',
      });
    }
    return next();
  };
}

module.exports = {
  requireAuth,
  requireRole,
};
