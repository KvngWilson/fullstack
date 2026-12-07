const verifyToken = require('./verifyToken');
const extractToken = require('./extractUser');
const { errorResponse } = require('../../shared/utils/response');

/**
 * Auth middleware: verifies JWT, injects req.user, handles errors.
 * Returns 401/403 as appropriate.
 */
async function authMiddleware(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return errorResponse(res, { message: 'No token provided', status: 401 });
  }

  const decoded = await verifyToken(token);
  if (!decoded) {
    return errorResponse(res, { message: 'Invalid or expired token', status: 401 });
  }

  try {
    const { pool } = require('../../config/db');
    const result = await pool.query('SELECT id, role, email_verified FROM users WHERE id = $1 AND is_active AND deleted_at IS NULL', [String(decoded.id)]);
    if (!result.rows.length) return errorResponse(res, { message: 'Inactive or unavailable account', status: 401 });
    req.user = { ...decoded, ...result.rows[0] };
  } catch { return errorResponse(res, { message: 'Authentication unavailable', status: 503 }); }
  return next();
}

module.exports = authMiddleware;
