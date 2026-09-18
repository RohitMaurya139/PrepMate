/**
 * The landing page's price list and tool captions.
 *
 * The page is public, and GET /api/billing/plans sits behind the gateway's
 * session check, so it cannot be fetched here. Rather than type the numbers in,
 * this imports backend/shared/pricing.js — the dependency-free module the
 * server charges from — so a price change reaches this page on the next build.
 */
import { INTERVIEW_PRICES, PRICES } from "../../../../backend/shared/pricing.js";

const coins = (value) => `${value} coins`;

const interviewCounts = Object.keys(INTERVIEW_PRICES)
  .map(Number)
  .sort((a, b) => a - b);

/** The two tables under "What things cost": paid work, then the smaller tools and what is free. */
export const priceTables = () => [
  [
    ...interviewCounts.map((count) => ({ label: `Mock interview · ${count} questions`, price: INTERVIEW_PRICES[count] })),
    { label: "Resume analysis", price: PRICES["resume-analysis"] },
    { label: "Learning roadmap", price: PRICES["roadmap-generate"] },
    { label: "JD match analysis", price: PRICES["jd-match"] },
  ],
  [
    { label: "Tailor a resume to a job", price: PRICES["resume-tailor"] },
    { label: "Rewrite a section (2–3 options)", price: PRICES["resume-assist"] },
    { label: "Builder review", price: PRICES["resume-draft-score"] },
    { label: "Rewrite one bullet", price: PRICES["resume-bullet"] },
    { label: "JD keyword check · saved resumes · downloads", price: null },
    { label: "Re-scoring identical text", price: null },
  ],
];

/** "30, 50 or 80 coins", for the interview card. */
export const interviewRange = () => {
  const prices = interviewCounts.map((count) => INTERVIEW_PRICES[count]);
  if (prices.length === 1) return coins(prices[0]);
  return `${prices.slice(0, -1).join(", ")} or ${prices.at(-1)} coins`;
};

export const toolPrices = () => ({
  scorer: coins(PRICES["resume-analysis"]),
  jdMatch: coins(PRICES["jd-match"]),
  interview: interviewRange(),
  roadmap: coins(PRICES["roadmap-generate"]),
});
