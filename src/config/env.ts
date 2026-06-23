/**
 * Validation stricte des variables d'environnement au démarrage.
 * Si une variable obligatoire manque, le serveur refuse de démarrer
 * avec un message clair plutôt qu'un crash obscur plus tard.
 */
import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default("3001"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI est obligatoire"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET doit faire au moins 16 caractères"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  FASTAPI_URL: z.string().default("http://127.0.0.1:8000"),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Variables d'environnement invalides :");
  console.error(parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
