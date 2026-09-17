import express from "express";

import { importBuilderProfile, improveBullet, scoreDraft, tailorDraft } from "../controllers/builder.controller.js";
import { createDraft, deleteDraft, duplicateDraft, getDraft, listDrafts, updateDraft } from "../controllers/drafts.controller.js";
import { downloadPdf } from "../controllers/pdf.controller.js";

const builderRouter = express.Router();

// Structured import from the user's uploaded resume: free, cached per upload.
builderRouter.post("/builder-import", importBuilderProfile);

// Paid writing help for the builder (prices in shared/pricing.js).
builderRouter.post("/assist/bullet", improveBullet);
builderRouter.post("/builder-score", scoreDraft);
builderRouter.post("/tailor", tailorDraft);

// Saved resumes: free, with their own rate-limit lane at the gateway.
builderRouter.get("/drafts", listDrafts);
builderRouter.post("/drafts", createDraft);
builderRouter.get("/drafts/:id", getDraft);
builderRouter.put("/drafts/:id", updateDraft);
builderRouter.delete("/drafts/:id", deleteDraft);
builderRouter.post("/drafts/:id/duplicate", duplicateDraft);

// One-click PDF download: free, with its own lane and a render queue.
builderRouter.post("/pdf", downloadPdf);

export default builderRouter;
