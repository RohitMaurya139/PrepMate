/**
 * The resume as a flat list of blocks for the Word (.docx) export.
 *
 * It follows the sheet: the same visible sections, headings, dates, scores and
 * links. Building the actual file (export/buildDocx.js) only lays these blocks
 * out, so what the document says is tested here without the docx library.
 *
 * Blocks: name, contact { items: [{ text, href }] }, heading, paragraph,
 * skills { label, text }, entry { title, subtitle, dates, detail, links } and bullet.
 */

import { formatDate, formatRange } from "./dates.js";
import { customSectionFor, sectionLabel, visibleSections } from "./layout.js";
import { contactItems, displayUrl, projectLinks, safeHref } from "./links.js";
import { clean, joined, scoreText } from "./text.js";

const paragraph = (text) => (clean(text) ? [{ type: "paragraph", text: clean(text) }] : []);

const bullets = (items) =>
  items
    .map((item) => clean(item.text))
    .filter(Boolean)
    .map((text) => ({ type: "bullet", text }));

const entry = ({ title, subtitle = "", dates = "", detail = "", links = [] }) => ({ type: "entry", title, subtitle, dates, detail, links });

/** Work experience and positions of responsibility read the same way. */
const role = (item, organisation, location = "") => {
  const title = clean(item.role);
  const where = joined([organisation, location], ", ");

  if (!title && !where) return [];

  return [entry({ title: title || where, subtitle: title ? where : "", dates: formatRange(item) }), ...bullets(item.bullets)];
};

const SECTION_BLOCKS = {
  summary: (resume) => paragraph(resume.summary),

  education: (resume) =>
    resume.education.flatMap((item) => {
      const degree = joined([item.degree, item.field], " in ");
      const place = joined([item.institution, item.location], ", ");

      if (!degree && !place) return [];

      return [
        entry({
          title: degree || place,
          subtitle: degree ? place : "",
          dates: formatRange(item, { education: true }),
          detail: scoreText(item),
        }),
      ];
    }),

  skills: (resume) =>
    resume.skillGroups.flatMap((group) => {
      const skills = group.skills.map(clean).filter(Boolean);
      return skills.length ? [{ type: "skills", label: clean(group.label), text: skills.join(", ") }] : [];
    }),

  experience: (resume) => resume.experience.flatMap((item) => role(item, item.company, item.location)),

  projects: (resume) =>
    resume.projects.flatMap((item) => {
      const name = clean(item.name);

      if (!name) return [];

      const links = projectLinks(item).map(({ text, href }) => ({ text, href }));

      return [entry({ title: name, subtitle: clean(item.techStack), dates: formatRange(item), links }), ...bullets(item.bullets)];
    }),

  certifications: (resume) =>
    resume.certifications.flatMap((item) => {
      const name = clean(item.name);

      if (!name) return [];

      const href = safeHref(item.link);

      return [
        entry({
          title: name,
          subtitle: clean(item.issuer),
          dates: formatDate(item.date),
          links: href ? [{ text: displayUrl(href), href }] : [],
        }),
      ];
    }),

  achievements: (resume) => bullets(resume.achievements),

  positions: (resume) => resume.positions.flatMap((item) => role(item, item.organisation)),

  coursework: (resume) => paragraph(resume.coursework),
};

export const docxBlocks = (resume) => {
  const blocks = [];
  const name = clean(resume.contact.name);
  const contact = contactItems(resume.contact).map(({ text, href }) => ({ text, href: href ?? null }));

  if (name) blocks.push({ type: "name", text: name });
  if (contact.length) blocks.push({ type: "contact", items: contact });

  for (const key of visibleSections(resume)) {
    const body = Object.hasOwn(SECTION_BLOCKS, key)
      ? SECTION_BLOCKS[key](resume)
      : bullets(customSectionFor(resume, key)?.items ?? []);

    if (body.length) blocks.push({ type: "heading", text: sectionLabel(resume, key) }, ...body);
  }

  return blocks;
};
