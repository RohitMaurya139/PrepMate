/**
 * Guards for fetching links a model wrote.
 *
 * Documentation links are checked before a roadmap is saved, which means
 * requesting URLs that came out of a prompt built from user input (the role and
 * the resume). A model can be talked into writing any URL, so a check must never
 * reach an internal address: https on the default port only, no raw IPs or
 * credentials, and every address a host resolves to must be public. Pure apart
 * from the injectable DNS resolver, so it is unit tested offline.
 */

import dns from "node:dns";
import net from "node:net";

const MAX_URL_LENGTH = 500;

// IPv4-mapped IPv6 addresses (::ffff:10.0.0.1) are matched against these too.
const PRIVATE_IPV4 = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

const PRIVATE_IPV6 = [
  ["::", 96],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
];

const blocked = new net.BlockList();

for (const [network, prefix] of PRIVATE_IPV4) blocked.addSubnet(network, prefix, "ipv4");
for (const [network, prefix] of PRIVATE_IPV6) blocked.addSubnet(network, prefix, "ipv6");

/** True for an address anyone on the internet could reach as well. */
export const isPublicAddress = (address) => {
  const family = net.isIP(String(address ?? ""));

  if (!family) return false;

  return !blocked.check(address, family === 6 ? "ipv6" : "ipv4");
};

/** Why a URL may not be fetched, or null when it may. */
export const unsafeReason = (value) => {
  if (typeof value !== "string" || !value || value.length > MAX_URL_LENGTH) return "not a usable URL";

  let url;

  try {
    url = new URL(value);
  } catch {
    return "not a usable URL";
  }

  if (url.protocol !== "https:") return "not https";
  if (url.port && url.port !== "443") return "non-standard port";
  if (url.username || url.password) return "embedded credentials";

  const host = url.hostname.replace(/^\[|\]$/g, "");

  if (net.isIP(host)) return "raw IP address";

  if (!host.includes(".") || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    return "not a public host name";
  }

  return null;
};

/**
 * A dns.lookup replacement for https.request that refuses non-public
 * addresses. The connection uses exactly the addresses checked here, so a DNS
 * answer that changes between the check and the connect cannot slip past.
 */
export const createSafeLookup =
  (resolve = dns.lookup) =>
  (hostname, options, callback) => {
    const done = typeof options === "function" ? options : callback;
    const settings = typeof options === "function" ? {} : (options ?? {});

    resolve(hostname, { all: true, verbatim: true }, (error, addresses) => {
      if (error) return done(error);

      const list = Array.isArray(addresses) ? addresses : [];

      if (!list.length || list.some((entry) => !isPublicAddress(entry.address))) {
        const refused = new Error(`Refusing to connect to a non-public address for ${hostname}`);
        refused.code = "EUNSAFEADDRESS";
        return done(refused);
      }

      if (settings.all) return done(null, list);

      const preferred = list.find((entry) => !settings.family || entry.family === settings.family) ?? list[0];

      return done(null, preferred.address, preferred.family);
    });
  };

/** What a final HTTP status says about a link. */
export const verdictForStatus = (status) => {
  if (status >= 200 && status < 300) return "ok";
  if (status === 404 || status === 410) return "broken";

  // 401/403/429 are usually bot protection and 5xx may be transient: the page
  // may well exist, so these links are kept, just not confirmed.
  return "inconclusive";
};

/** A deep link that redirects to the site's front page is a missing page in disguise. */
export const isHomepageBounce = (originalUrl, finalUrl) => {
  const from = new URL(originalUrl);
  const to = new URL(finalUrl);

  return from.pathname.split("/").some(Boolean) && (to.pathname === "/" || to.pathname === "");
};
