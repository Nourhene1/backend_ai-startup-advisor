/**
 * Relaie le flux SSE émis par le service FastAPI (agents IA) vers le client
 * HTTP (Next.js), tout en sauvegardant chaque résultat d'agent dans MongoDB
 * au fur et à mesure qu'il arrive.
 */
import { Response } from "express";
import { env } from "../config/env";
import { Analysis } from "../models/Analysis";
import { Types } from "mongoose";

interface StartupIdeaPayload {
  description: string;
  target_market?: string;
  language: "fr" | "en";
}

/**
 * Parse les blocs SSE bruts ("event: ...\ndata: ...\n\n") en objets structurés.
 * Le flux peut arriver découpé en chunks qui ne correspondent pas exactement
 * aux frontières d'un event SSE, donc on bufferise et on découpe sur "\n\n".
 */
function parseSSEChunk(buffer: string): { events: { event: string; data: string }[]; rest: string } {
  const events: { event: string; data: string }[] = [];
  const blocks = buffer.split("\n\n");
  // Le dernier élément peut être incomplet (pas encore de \n\n final) -> on le garde en reste
  const rest = blocks.pop() ?? "";

  for (const block of blocks) {
    if (!block.trim()) continue;
    const eventMatch = block.match(/^event:\s*(.*)$/m);
    const dataMatch = block.match(/^data:\s*(.*)$/m);
    if (eventMatch && dataMatch) {
      events.push({ event: eventMatch[1].trim(), data: dataMatch[1].trim() });
    }
  }

  return { events, rest };
}

export async function streamAnalysis(
  analysisId: Types.ObjectId,
  payload: StartupIdeaPayload,
  clientRes: Response
): Promise<void> {
  // Headers SSE vers le client Next.js
  clientRes.setHeader("Content-Type", "text/event-stream");
  clientRes.setHeader("Cache-Control", "no-cache");
  clientRes.setHeader("Connection", "keep-alive");
  clientRes.flushHeaders?.();

  await Analysis.findByIdAndUpdate(analysisId, { status: "in_progress" });

  const upstreamController = new AbortController();

  // Si le client ferme la connexion (ferme l'onglet), on arrête l'appel FastAPI
  clientRes.on("close", () => upstreamController.abort());

  try {
    const upstream = await fetch(`${env.FASTAPI_URL}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: upstreamController.signal,
    });

    if (!upstream.ok || !upstream.body) {
      throw new Error(`FastAPI a répondu avec le statut ${upstream.status}`);
    }

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const resultsAccumulator: Record<string, unknown> = {};

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const { events, rest } = parseSSEChunk(buffer);
      buffer = rest;

      for (const evt of events) {
        // Relai immédiat vers le client -> il voit la progression en direct
        clientRes.write(`event: ${evt.event}\ndata: ${evt.data}\n\n`);

        if (evt.event === "agent_complete") {
          try {
            const parsed = JSON.parse(evt.data) as { agent: string; result: Record<string, unknown> };
            Object.assign(resultsAccumulator, parsed.result);
            // Sauvegarde incrémentale en DB -> si le process crash, on garde ce qui est déjà fait
            await Analysis.findByIdAndUpdate(analysisId, { results: resultsAccumulator });
          } catch (e) {
            console.error("Erreur de parsing d'un event agent_complete :", e);
          }
        }

        if (evt.event === "agent_error") {
          const parsed = JSON.parse(evt.data) as { message: string };
          await Analysis.findByIdAndUpdate(analysisId, {
            status: "failed",
            errorMessage: parsed.message,
          });
        }

        if (evt.event === "analysis_complete") {
          await Analysis.findByIdAndUpdate(analysisId, { status: "completed" });
        }
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur inconnue";
    console.error("Erreur de streaming depuis FastAPI :", message);
    await Analysis.findByIdAndUpdate(analysisId, { status: "failed", errorMessage: message });
    clientRes.write(`event: agent_error\ndata: ${JSON.stringify({ message })}\n\n`);
  } finally {
    clientRes.end();
  }
}
