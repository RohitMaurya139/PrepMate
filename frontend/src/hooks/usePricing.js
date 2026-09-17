import { useEffect, useState } from "react";
import { getPlans } from "../apis/billing.api";

/**
 * One pricing request per page load, shared by every component that shows a
 * price. Each page used to fetch its own copy, spending the billing route's
 * 20-per-minute rate limit that checkout depends on. A failed request is
 * forgotten so the next component to mount can try again.
 */
let pricingRequest = null;

const loadPricing = () => {
  pricingRequest ??= getPlans()
    .then((data) => Object.fromEntries((data?.pricing ?? []).map((item) => [item.action, item])))
    .catch((error) => {
      pricingRequest = null;
      throw error;
    });

  return pricingRequest;
};

/**
 * Prices as published by the billing service, keyed by action.
 *
 * Empty until loaded. The server charges its own prices regardless, so a
 * failed fetch only hides the cost labels -- it can never change what is paid.
 */
export const usePricing = () => {
  const [pricing, setPricing] = useState({});

  useEffect(() => {
    let cancelled = false;

    loadPricing()
      .then((loaded) => {
        if (!cancelled) setPricing(loaded);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  return pricing;
};

/** " · 50 coins" for a button label, or "" while prices are unknown. */
export const costLabel = (coins) => (Number.isFinite(coins) ? ` · ${coins} coins` : "");
