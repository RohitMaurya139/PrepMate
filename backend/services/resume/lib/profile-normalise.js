/**
 * The structured profile the AI extracts from an uploaded resume, checked
 * against the resume's own text before it reaches the builder.
 *
 * The model is told to copy, not write, but a reply can still invent an
 * email, a metric or a skill. Whatever cannot be found in the source is
 * dropped:
 *   - contact details must appear verbatim (phone numbers compared by digits)
 *   - bullets must mostly reuse the resume's words and add no numbers
 *   - skills must be mentioned by name; dates must use a year the resume shows
 *
 * Shapes match the builder's version 2 resume without ids, so the frontend
 * normalises the result straight into a draft.
 */

import { hasNewNumbers, isGrounded, numbersIn, tokenOverlap } from "./grounding.js";

export const PROFILE_CAPS = Object.freeze({
  entries: 12,
  bullets: 10,
  bulletChars: 400,
  skillGroups: 10,
  skills: 60,
  links: 3,
  achievements: 12,
});

const DATE = /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/;
const BULLET_GLYPH = /^\s*[•●◦▪*–—-]+\s*/;
const SCORE_TYPES = ["cgpa", "percentage"];

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

const text = (value, max = 160) => (typeof value === "string" ? value.trim().slice(0, max) : "");

const objects = (value, max) => (Array.isArray(value) ? value.filter(isObject).slice(0, max) : []);

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const lines = (value, max) =>
  (Array.isArray(value) ? value : [])
    .map((item) => text(typeof item === "string" ? item : item?.text, max).replace(BULLET_GLYPH, ""))
    .filter(Boolean);

export const normaliseProfile = (parsed, { sourceText = "" } = {}) => {
  const reply = isObject(parsed) ? parsed : {};
  const source = String(sourceText ?? "");
  const sourceLower = source.toLowerCase();
  const sourceDigits = source.replace(/\D/g, "");
  const sourceNumbers = numbersIn(source);

  /** Mostly the resume's own words, and no numbers it doesn't contain. */
  const grounded = (value, minOverlap = 0.5) =>
    value && tokenOverlap(value, source) >= minOverlap && !hasNewNumbers(value, source) ? value : "";

  /** A skill or tool the resume names as a whole word ("Go" must not match "Google"). */
  const mentions = (value) =>
    Boolean(value) && new RegExp(`(^|[^a-z0-9])${escapeRegExp(value.toLowerCase())}($|[^a-z0-9+#])`).test(sourceLower);

  const date = (value) => {
    const candidate = text(value, 7);
    return DATE.test(candidate) && sourceNumbers.has(candidate.slice(0, 4)) ? candidate : "";
  };

  const datesOf = (entry) => ({
    start: date(entry.start),
    end: date(entry.end),
    current: entry.current === true,
    dateText: grounded(text(entry.dateText, 60), 0.6),
  });

  /** A link counts when its handle (the last part of its path) appears in the resume. */
  const link = (value) => {
    const raw = text(value, 300);
    const path = raw.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "").toLowerCase();
    const handle = path.split("/").filter(Boolean).pop();

    return handle && sourceLower.includes(handle) ? raw : "";
  };

  const bulletsOf = (value) =>
    lines(value, PROFILE_CAPS.bulletChars)
      .filter((line) => isGrounded(line, source, { minOverlap: 0.6 }))
      .slice(0, PROFILE_CAPS.bullets)
      .map((line) => ({ text: line }));

  const contactReply = isObject(reply.contact) ? reply.contact : {};
  const name = text(contactReply.name, 120);
  const email = text(contactReply.email, 120);
  const phone = text(contactReply.phone, 40);
  const phoneDigits = phone.replace(/\D/g, "");

  const contact = {
    name: name && sourceLower.includes(name.toLowerCase()) ? name : "",
    email: email && sourceLower.includes(email.toLowerCase()) ? email : "",
    phone: phoneDigits.length >= 7 && sourceDigits.includes(phoneDigits) ? phone : "",
    location: grounded(text(contactReply.location, 120), 0.6),
    linkedin: link(contactReply.linkedin),
    github: link(contactReply.github),
    links: objects(contactReply.links, PROFILE_CAPS.links * 2)
      .map((item) => ({ label: text(item.label, 40), url: link(item.url) }))
      .filter((item) => item.url)
      .slice(0, PROFILE_CAPS.links),
  };

  const seenSkills = new Set();
  let skillRoom = PROFILE_CAPS.skills;

  const skillGroups = objects(reply.skillGroups, PROFILE_CAPS.skillGroups)
    .map((group) => {
      const skills = [];

      for (const raw of Array.isArray(group.skills) ? group.skills : []) {
        const skill = text(raw, 60);
        const key = skill.toLowerCase();

        if (!skill || skillRoom === 0 || seenSkills.has(key) || !mentions(skill)) continue;

        seenSkills.add(key);
        skills.push(skill);
        skillRoom -= 1;
      }

      return { label: text(group.label, 40), skills };
    })
    .filter((group) => group.skills.length);

  /** Work experience, and positions of responsibility, which share a shape. */
  const roles = (value, organisationKey) =>
    objects(value, PROFILE_CAPS.entries)
      .map((entry) => ({
        role: grounded(text(entry.role)),
        [organisationKey]: grounded(text(entry[organisationKey])),
        ...(organisationKey === "company" ? { location: grounded(text(entry.location, 120), 0.6) } : {}),
        ...datesOf(entry),
        bullets: bulletsOf(entry.bullets),
      }))
      .filter((entry) => entry.role || entry[organisationKey]);

  const projects = objects(reply.projects, PROFILE_CAPS.entries)
    .map((project) => ({
      name: grounded(text(project.name)),
      techStack: text(project.techStack, 300)
        .split(",")
        .map((item) => item.trim())
        .filter(mentions)
        .join(", "),
      repoUrl: link(project.repoUrl),
      liveUrl: link(project.liveUrl),
      ...datesOf(project),
      bullets: bulletsOf(project.bullets),
    }))
    .filter((project) => project.name);

  const scoreOf = (value) => {
    const score = text(value, 20);
    const numbers = [...numbersIn(score)];
    return numbers.length && numbers.every((number) => sourceNumbers.has(number)) ? score : "";
  };

  const education = objects(reply.education, PROFILE_CAPS.entries)
    .map((entry) => ({
      institution: grounded(text(entry.institution)),
      degree: grounded(text(entry.degree)),
      field: grounded(text(entry.field)),
      location: grounded(text(entry.location, 120), 0.6),
      ...datesOf(entry),
      scoreType: SCORE_TYPES.includes(entry.scoreType) ? entry.scoreType : "",
      score: scoreOf(entry.score),
    }))
    .filter((entry) => entry.institution || entry.degree);

  const certifications = objects(reply.certifications, PROFILE_CAPS.entries)
    .map((item) => ({
      name: grounded(text(item.name)),
      issuer: grounded(text(item.issuer), 0.6),
      date: date(item.date),
      link: link(item.link),
    }))
    .filter((item) => item.name);

  const achievements = lines(reply.achievements, PROFILE_CAPS.bulletChars)
    .filter((line) => isGrounded(line, source, { minOverlap: 0.6 }))
    .slice(0, PROFILE_CAPS.achievements)
    .map((line) => ({ text: line }));

  return {
    contact,
    summary: grounded(text(reply.summary, 1200), 0.6),
    skillGroups,
    experience: roles(reply.experience, "company"),
    projects,
    education,
    certifications,
    achievements,
    positions: roles(reply.positions, "organisation"),
    coursework: grounded(text(reply.coursework, 600), 0.6),
  };
};
