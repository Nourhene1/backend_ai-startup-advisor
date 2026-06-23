import express from "express";
import cors from "cors";
import { env } from "./config/env";
import { connectDB } from "./config/db";
import authRoutes from "./routes/authRoutes";
import analysisRoutes from "./routes/analysisRoutes";
import { errorHandler } from "./middleware/errorHandler";

async function main(): Promise<void> {
  await connectDB();

  const app = express();

  app.use(cors({ origin: env.CORS_ORIGIN }));
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/analyses", analysisRoutes);

  // Doit être enregistré APRÈS les routes pour catch leurs erreurs
  app.use(errorHandler);

  app.listen(Number(env.PORT), () => {
    console.log(`🚀 Backend démarré sur http://localhost:${env.PORT}`);
  });
}

main().catch((err) => {
  console.error("Erreur fatale au démarrage :", err);
  process.exit(1);
});
