import { formatDay } from "../scorer/reportView.js";

/**
 * What the billing page says, derived from what the billing service publishes
 * (GET /api/billing/plans and /history). Pure, so it is tested without a browser.
 */

/** Where each priced action is used. Descriptive only: prices and labels come from the server. */
const WHERE = {
  "interview-start": "Mock interviews",
  "resume-analysis": "Resume scorer",
  "roadmap-generate": "Learning roadmap",
  "jd-match": "JD match · the keyword check is free",
  "resume-assist": "Resume scorer and builder",
  "resume-bullet": "Resume builder",
  "resume-draft-score": "Resume builder",
  "resume-tailor": "Resume builder",
};

/** Rows for the price table: the interview's lengths on one row, then every other action. */
export const priceRows = (pricing) =>
  Object.values(pricing).map((item) =>
    item.coinsByQuestions
      ? {
          action: item.action,
          label: item.label,
          where: `${WHERE[item.action]} · ${Object.keys(item.coinsByQuestions).join(" / ")} questions`,
          coins: Object.values(item.coinsByQuestions).join(" / "),
        }
      : { action: item.action, label: item.label, where: WHERE[item.action] ?? "", coins: String(item.coins) }
  );

/** The Starter card's lines, the first worked out from today's interview price. */
export const planFeatures = (plan, pricing) => {
  const perInterview = pricing["interview-start"]?.coinsByQuestions?.[6];
  const interviews = Number.isFinite(perInterview) && perInterview > 0 ? Math.floor(plan.interviewCoins / perInterview) : 0;

  return [
    ...(interviews > 0 ? [`${interviews} six-question mock interview${interviews === 1 ? "" : "s"}`] : []),
    "Resume analysis and JD matching",
    "Roadmaps and AI writing help",
    "Coins never expire",
  ];
};

/**
 * Purchases as ledger rows. An order never paid (a checkout closed part-way)
 * is left out; one paid but not yet credited says so rather than showing coins
 * that have not arrived.
 */
export const ledgerRows = (payments) =>
  payments
    .filter((payment) => payment.status === "paid" || payment.status === "failed")
    .map((payment) => {
      const name = `${payment.planId.charAt(0).toUpperCase()}${payment.planId.slice(1)} · ₹${payment.amount}`;
      const credited = payment.status === "paid" && payment.coinsCredited;

      return {
        id: payment._id,
        date: formatDay(payment.createdAt),
        text: name,
        note: payment.status === "failed" ? "payment failed" : credited ? "" : "paid · coins on their way",
        delta: credited ? `+${payment.interviewCoins}` : "",
      };
    });
