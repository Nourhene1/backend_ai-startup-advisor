import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { Types } from "mongoose";
import { Analysis } from "../models/Analysis";
import { AppError } from "../middleware/errorHandler";
import { streamAnalysis } from "../services/agentProxy";

const createAnalysisSchema = z.object({
  description: z.string().min(20, "La description doit faire au moins 20 caractères"),
  target_market: z.string().optional(),
  language: z.enum(["fr", "en"]).default("fr"),
});

/**
 * Crée une nouvelle analyse et stream immédiatement la progression des agents.
 * C'est volontairement un seul endpoint (create + stream) pour simplifier le
 * flux côté frontend : un seul appel POST avec EventSource-compatible response.
 */
export async function createAndStreamAnalysis(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = createAnalysisSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message ?? "Données invalides", 400);
    }
    if (!req.user) {
      throw new AppError("Non authentifié", 401);
    }

    const { description, target_market, language } = parsed.data;

    const analysis = await Analysis.create({
      userId: new Types.ObjectId(req.user.userId),
      description,
      targetMarket: target_market,
      language,
      status: "pending",
    });

    await streamAnalysis(
      analysis._id,
      { description, target_market, language },
      res
    );
  } catch (err) {
    next(err);
  }
}

export async function listAnalyses(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Non authentifié", 401);
    }

    const analyses = await Analysis.find({ userId: req.user.userId })
      .sort({ createdAt: -1 })
      .select("-results"); // liste légère, pas besoin des résultats complets

    res.status(200).json({ analyses });
  } catch (err) {
    next(err);
  }
}

export async function getAnalysisById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Non authentifié", 401);
    }

    const analysis = await Analysis.findOne({
      _id: req.params.id,
      userId: req.user.userId,
    });

    if (!analysis) {
      throw new AppError("Analyse introuvable", 404);
    }

    res.status(200).json({ analysis });
  } catch (err) {
    next(err);
  }
}
