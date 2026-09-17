/**
 * Friendly checks on contact details, shown as hints under the fields.
 *
 * They never block saving: a resume is a draft until the user downloads it.
 * Each message says what looks wrong and how to fix it.
 */

import { safeHref } from "./links.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const WEB_SCHEME = /^https?:\/\//i;

const text = (value) => (typeof value === "string" ? value.trim() : "");

/** A profile field should hold a handle or a link on its own site. */
const profileIssue = (value, { domain, name, example }) => {
  const raw = text(value);

  if (!raw) return "";

  const path = raw.replace(WEB_SCHEME, "").replace(/^www\./i, "");
  const host = path.split("/")[0].toLowerCase();

  const wrongScheme = SCHEME.test(raw) && !WEB_SCHEME.test(raw);
  const otherSite = host.includes(".") && host !== domain && !host.endsWith(`.${domain}`);

  return wrongScheme || otherSite || /\s/.test(path) ? `Use your ${name} profile link, like ${example}.` : "";
};

/** `{ email?, phone?, linkedin?, github?, links?: { [linkId]: message } }`, empty when all is well. */
export const contactIssues = (contact = {}) => {
  const issues = {};

  const email = text(contact.email);
  if (email && !EMAIL.test(email)) {
    issues.email = "This doesn't look like an email address. Check for a missing @ or domain.";
  }

  const phone = text(contact.phone);
  const digits = phone.replace(/\D/g, "");
  if (phone && (digits.length < 8 || digits.length > 15)) {
    issues.phone = "Enter a full phone number with the country code (8 to 15 digits), like +91 98765 43210.";
  }

  const linkedin = profileIssue(contact.linkedin, { domain: "linkedin.com", name: "LinkedIn", example: "linkedin.com/in/your-name" });
  if (linkedin) issues.linkedin = linkedin;

  const github = profileIssue(contact.github, { domain: "github.com", name: "GitHub", example: "github.com/your-name" });
  if (github) issues.github = github;

  const links = {};

  for (const link of Array.isArray(contact.links) ? contact.links : []) {
    if (text(link?.url) && !safeHref(link.url)) links[link.id] = "Enter a web address, like yourname.dev.";
  }

  if (Object.keys(links).length) issues.links = links;

  return issues;
};
