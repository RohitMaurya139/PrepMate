/**
 * Who a request counts against for rate limiting.
 *
 * Signed-in users are limited per account. Anonymous requests use `req.ip`,
 * which Express derives from X-Forwarded-For only as far as `trust proxy`
 * allows. The previous code read the left-most X-Forwarded-For entry directly;
 * behind a load balancer that value is whatever the client sent, so rotating it
 * escaped the limit entirely.
 */
export const rateLimitIdentity = (req) =>
  req?.user?.userId || req?.ip || req?.socket?.remoteAddress || "unknown";
