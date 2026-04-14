// authMiddleware.js
// This runs before any route that needs the user to be logged in
// It checks the Authorization header, verifies the JWT token,
// and puts the user info on the request object so routes can use it

const jwt = require("jsonwebtoken");
const logger = require("../logger");

function authMiddleware(req, res, next) {
  // the header should look like: Authorization: Bearer eyJhbGci...
  const authHeader = req.headers["authorization"];

  if (!authHeader) {
    return res.status(401).json({ error: "unauthorized" });
  }

  // split "Bearer <token>" to get just the token part
  const parts = authHeader.split(" ");

  if (parts.length !== 2 || parts[0] !== "Bearer") {
    return res.status(401).json({ error: "unauthorized" });
  }

  const token = parts[1];

  try {
    // verify checks the signature and expiry date automatically
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // put the user info on the request so routes can access it
    // e.g. req.user.id, req.user.email
    req.user = {
      id: decoded.user_id,
      email: decoded.email,
    };

    // move on to the actual route handler
    next();
  } catch (err) {
    // jwt.verify throws if the token is invalid or expired
    logger.warn("Invalid JWT token", { error: err.message });
    return res.status(401).json({ error: "unauthorized" });
  }
}

module.exports = authMiddleware;
