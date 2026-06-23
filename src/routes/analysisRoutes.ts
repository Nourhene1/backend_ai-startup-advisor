import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import {
  createAndStreamAnalysis,
  listAnalyses,
  getAnalysisById,
} from "../controllers/analysisController";

const router = Router();

router.use(requireAuth);

router.post("/", createAndStreamAnalysis);
router.get("/", listAnalyses);
router.get("/:id", getAnalysisById);

export default router;
