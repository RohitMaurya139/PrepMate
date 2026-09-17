import express from "express";
import {
  creditCoinsInternal,
  login,
  logout,
  refundCoinsInternal,
  settleCoinsInternal,
  spendCoinsInternal,
} from "../controllers/auth.controller.js";

const authRouter = express.Router();

// Anonymous: the gateway lets these through without a session. Logout is a
// POST so a cross-site page cannot sign someone out with a plain link or image.
authRouter.post("/login", login);
authRouter.post("/logout", logout);

// Service-to-service only. The gateway 404s every /internal path from outside,
// and each handler also requires INTERNAL_API_SECRET. Coins are spent, refunded
// and settled by the AI services themselves, which know whether the paid work
// succeeded; the browser can no longer choose a price or skip paying.
authRouter.post("/internal/coins/spend", spendCoinsInternal);
authRouter.post("/internal/coins/refund", refundCoinsInternal);
authRouter.post("/internal/coins/settle", settleCoinsInternal);
authRouter.post("/internal/coins/credit", creditCoinsInternal);

export default authRouter;
