import redis from "../../shared/redis/redis.js";
import { sessionKey } from "../../shared/session.js";
import { SESSION_COOKIE } from "../../shared/session.js";

/**
 * Resolve the session cookie into `req.user`.
 *
 * This is the only place identity enters the system -- every downstream service
 * trusts the `x-user-id` header derived from it.
 */
export const isAuth = async (req, res, next) => {
  try {
    const sessionId = req.cookies?.[SESSION_COOKIE];

    if (!sessionId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const session = await redis.get(sessionKey(sessionId));

    if (!session) {
      return res.status(401).json({ success: false, message: "Session expired" });
    }

    let parsed;
    try {
      parsed = JSON.parse(session);
    } catch {
      // Corrupt session payload: drop it and make the user sign in again
      // rather than 500-ing on every subsequent request.
      await redis.del(sessionKey(sessionId));
      return res.status(401).json({ success: false, message: "Session expired" });
    }

    if (!parsed?.userId) {
      return res.status(401).json({ success: false, message: "Session expired" });
    }

    req.user = parsed;
    req.sessionId = sessionId;

    return next();
  } catch (error) {
    return next(error);
  }
};
