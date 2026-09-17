/**
 * Returns the session the gateway already resolved. No database round-trip:
 * `req.user` is populated by isAuth from Redis.
 */
export const getCurrentUser = async (req, res) => {
  res.status(200).json({ success: true, user: req.user });
};
