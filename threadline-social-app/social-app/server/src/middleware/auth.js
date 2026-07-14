const jwt = require('jsonwebtoken');

/**
 * Requires a valid Bearer token. Rejects the request with 401 if missing/invalid.
 * Attaches { id, username } to req.user on success.
 */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.sub, username: payload.username };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

/**
 * Optional auth: if a valid token is present, attaches req.user.
 * Otherwise continues as an anonymous request. Useful for endpoints
 * whose response shape changes when the caller is logged in
 * (e.g. "did I already like this post").
 */
function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme === 'Bearer' && token) {
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      req.user = { id: payload.sub, username: payload.username };
    } catch (err) {
      // Ignore invalid tokens on optional routes; treat as anonymous.
    }
  }
  next();
}

module.exports = { requireAuth, optionalAuth };
