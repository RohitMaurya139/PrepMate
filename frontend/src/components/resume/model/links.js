/**
 * Links as printed on the resume: readable text plus a safe, clickable href.
 *
 * Browsers keep <a href> links clickable in a saved PDF, and recruiters click
 * them. Only web, mailto and tel links are ever produced; anything else (a
 * `javascript:` URL typed into a field, say) prints as text or not at all.
 */

import { githubLink, linkedinLink } from "../profileLinks.js";

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const WEB_SCHEME = /^https?:\/\//i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const text = (value) => (typeof value === "string" ? value.trim() : "");

/** A normalised http(s) URL, or null. Adds https:// when the scheme is missing. */
export const safeHref = (value) => {
  const raw = text(value);

  if (!raw) return null;

  const hasWebScheme = WEB_SCHEME.test(raw);

  if (!hasWebScheme && SCHEME.test(raw)) return null;

  let url;

  try {
    url = new URL(hasWebScheme ? raw : `https://${raw}`);
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  if (!url.hostname.includes(".") || url.username || url.password) return null;

  return url.href;
};

/** "https://www.priya.dev/" -> "priya.dev" */
export const displayUrl = (href) => href.replace(WEB_SCHEME, "").replace(/^www\./i, "").replace(/\/+$/, "");

const phoneHref = (phone) => {
  const digits = phone.replace(/\D/g, "");

  if (digits.length < 7 || digits.length > 15) return null;

  return `tel:${phone.startsWith("+") ? "+" : ""}${digits}`;
};

/** The contact line, in print order: `[{ kind, text, href }]`. */
export const contactItems = (contact = {}) => {
  const items = [];

  const email = text(contact.email);
  if (email) items.push({ kind: "email", text: email, href: EMAIL.test(email) ? `mailto:${email}` : null });

  const phone = text(contact.phone);
  if (phone) items.push({ kind: "phone", text: phone, href: phoneHref(phone) });

  const location = text(contact.location);
  if (location) items.push({ kind: "location", text: location, href: null });

  const linkedin = linkedinLink(contact.linkedin);
  if (linkedin) items.push({ kind: "linkedin", text: linkedin, href: safeHref(linkedin) });

  const github = githubLink(contact.github);
  if (github) items.push({ kind: "github", text: github, href: safeHref(github) });

  for (const link of Array.isArray(contact.links) ? contact.links : []) {
    const href = safeHref(link?.url);
    if (href) items.push({ kind: "link", text: displayUrl(href), href });
  }

  return items;
};

/** A repository link: a full URL on any host, or a GitHub "user/repo" path. */
const repoHref = (value) => {
  const raw = text(value);

  if (!raw || (!WEB_SCHEME.test(raw) && SCHEME.test(raw))) return null;

  const path = raw.replace(WEB_SCHEME, "").replace(/^www\./i, "").replace(/^\/+/, "");
  const hasHost = path.split("/")[0].includes(".");

  return safeHref(hasHost ? raw : `github.com/${path}`);
};

export const projectLinks = (project = {}) => {
  const links = [];

  const repo = repoHref(project.repoUrl);
  if (repo) links.push({ kind: "repo", text: displayUrl(repo), href: repo });

  const live = safeHref(project.liveUrl);
  if (live) links.push({ kind: "live", text: displayUrl(live), href: live });

  return links;
};
