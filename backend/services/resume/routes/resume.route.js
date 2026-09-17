import express from "express";

import { analyseJobMatch, assistResume, listJobMatches, previewJobMatch } from "../controllers/career.controller.js";
import {
  addResume,
  analyseLibraryResume,
  deleteLibraryResume,
  getLibraryResume,
  listResumes,
  setDefaultResume,
} from "../controllers/library.controller.js";
import { deleteResume, getResume, upgradeReport, uploadResume } from "../controllers/resume.controller.js";
import { upload } from "../middleware/multer.js";

const resumeRouter = express.Router();

// Upload and analyse in one step; the resume becomes the default.
resumeRouter.post("/upload", upload.single("resume"), uploadResume);
resumeRouter.get("/get-resume", getResume);
resumeRouter.delete("/", deleteResume);

// The resume library.
resumeRouter.get("/library", listResumes);
resumeRouter.post("/library", upload.single("resume"), addResume);
resumeRouter.get("/library/:id", getLibraryResume);
resumeRouter.post("/library/:id/analyse", analyseLibraryResume);
resumeRouter.put("/library/:id/default", setDefaultResume);
resumeRouter.delete("/library/:id", deleteLibraryResume);

// Career tools built on a library resume.
resumeRouter.post("/jd-match/preview", previewJobMatch);
resumeRouter.post("/jd-match", analyseJobMatch);
resumeRouter.get("/jd-match", listJobMatches);
resumeRouter.post("/assist", assistResume);

// One free re-score for analyses made before the marking scheme.
resumeRouter.post("/upgrade-report", upgradeReport);

export default resumeRouter;
