/**
 * Contact links as printed on the resume.
 *
 * The builder asks for a "LinkedIn URL" and suggests `linkedin.com/in/rahul`,
 * but the template used to prefix `linkedin.com/in/` unconditionally and print
 * `linkedin.com/in/linkedin.com/in/rahul`. A handle, a bare path and a full URL
 * now all print the same way.
 */

const clean = (value) =>
  typeof value === "string"
    ? value.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "")
    : "";

const profileLink = (value, domain, handlePath) => {
  const link = clean(value);

  if (!link) return null;

  // Already a link on this site: keep its own path (a company page, say).
  if (link.toLowerCase().startsWith(`${domain}/`)) return `${domain}/${link.slice(domain.length + 1)}`;

  let handle = link.replace(/^@/, "");

  if (handlePath && handle.toLowerCase().startsWith(handlePath)) handle = handle.slice(handlePath.length);

  return handle ? `${domain}/${handlePath}${handle}` : null;
};

export const linkedinLink = (value) => profileLink(value, "linkedin.com", "in/");

export const githubLink = (value) => profileLink(value, "github.com", "");
