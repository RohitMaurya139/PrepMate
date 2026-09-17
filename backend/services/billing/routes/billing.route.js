import express from "express";
import {
  createOrder,
  getPaymentHistory,
  listPlans,
  verifyPayment,
} from "../controllers/billing.controller.js";

const billingRouter = express.Router();

billingRouter.get("/plans", listPlans);
billingRouter.get("/history", getPaymentHistory);
billingRouter.post("/create", createOrder);
billingRouter.post("/verify", verifyPayment);

export default billingRouter;
