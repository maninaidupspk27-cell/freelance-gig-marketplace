const jwt = require('jsonwebtoken');
const { env, requireEnv } = require('../config/env');

function getJwtSecret() {
  return requireEnv('JWT_SECRET', process.env.JWT_SECRET || env.jwtSecret);
}

function signToken(payload, options = {}) {
  const secret = getJwtSecret();
  return jwt.sign(payload, secret, {
    expiresIn: options.expiresIn || env.jwtExpiresIn,
  });
}

function verifyToken(token) {
  const secret = getJwtSecret();
  return jwt.verify(token, secret);
}

module.exports = {
  signToken,
  verifyToken,
};
