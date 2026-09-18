import { useEffect, useState } from "react";
import { getPlans } from "../apis/billing.api";

/**
 * One pricing request per page load, shared by every component that shows a
 * price. Each page used to fetch its own copy, spending the billing route's
 * 20-per-minute rate limit that checkout depends on. A failed request is
 * forgotten so the next component to mount can try again.
 */
let plansRequest = null;

// The whole response is cached, so prices and plans share one request.
const loadPlans = () => {
  plansRequest ??= getPlans().catch((error) => {
    plansRequest = null;
    throw error;
  });

  return plansRequest;
};

const loadPricing = () =>
  loadPlans().then((data) => Object.fromEntries((data?.pricing ?? []).map((item) => [item.action, item])));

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

/**
 * The coin plans on sale, as published by the billing service: price, coins
 * and id. Empty until loaded, and after a failed fetch; `loaded` tells the two apart.
 */
export const usePlans = () => {
  const [state, setState] = useState({ plans: [], loaded: false });

  useEffect(() => {
    let cancelled = false;

    loadPlans()
      .then((data) => {
        if (!cancelled) setState({ plans: data?.plans ?? [], loaded: true });
      })
      .catch(() => {
        if (!cancelled) setState({ plans: [], loaded: true });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
};

/** " · 50 coins" for a button label, or "" while prices are unknown. */
export const costLabel = (coins) => (Number.isFinite(coins) ? ` · ${coins} coins` : "");
