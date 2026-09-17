import proxy from "express-http-proxy";
import { badGateway } from "../../shared/http/http.js";

/**
 * Proxy a route to a downstream service, injecting the authenticated user id.
 *
 * Downstream services perform no authentication of their own -- they trust
 * `x-user-id`. The gateway is therefore the only place allowed to set it, and
 * any client-supplied copy is stripped at the edge before this runs.
 */
export const proxyWithHeaders = (serviceUrl, { timeout = 30_000, name = "service" } = {}) => {
  if (!serviceUrl) {
    throw new Error(`[gateway] missing service URL for ${name}`);
  }

  return proxy(serviceUrl, {
    timeout,

    // Stream the request body straight through instead of buffering it. Keeps
    // 20MB resume uploads off the gateway heap and avoids re-serialising JSON.
    parseReqBody: false,

    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      // Defence in depth: never forward an inbound value for these.
      delete proxyReqOpts.headers["x-user-id"];
      delete proxyReqOpts.headers["x-user-email"];

      if (srcReq.user?.userId) {
        proxyReqOpts.headers["x-user-id"] = srcReq.user.userId;
        proxyReqOpts.headers["x-user-email"] = srcReq.user.email ?? "";
      }

      return proxyReqOpts;
    },

    proxyErrorHandler: (err, res, next) => {
      // Log the underlying cause: "service unavailable" on its own is not
      // enough to tell a stopped container from a timeout or a reset socket.
      console.error(`[gateway] proxy error for ${name}: ${err?.code ?? "no code"} - ${err?.message}`);

      const unreachable = ["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENOTFOUND", "ETIMEDOUT"];

      if (unreachable.includes(err?.code) || err?.code === "ECONNABORTED") {
        return next(badGateway(`The ${name} service is unavailable. Please try again.`));
      }

      return next(err);
    },
  });
};

/**
 * Same proxy, but for routes that must stay anonymous (login/logout).
 * No user header is ever attached.
 */
export const publicProxy = (serviceUrl, options = {}) => proxyWithHeaders(serviceUrl, options);
