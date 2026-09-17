import express from "express";
import {
  deleteRoadmap,
  generateRoadmap,
  getAllRoadmap,
  getRoadmapbyId,
} from "../controllers/roadmap.controller.js";

const roadmapRouter = express.Router();

roadmapRouter.post("/generate", generateRoadmap);

// "/all" must stay above "/:id" or it would be captured as a roadmap id.
roadmapRouter.get("/all", getAllRoadmap);
roadmapRouter.get("/:id", getRoadmapbyId);
roadmapRouter.delete("/:id", deleteRoadmap);

export default roadmapRouter;
