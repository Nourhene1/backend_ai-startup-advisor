import { Schema, model, Document, Types } from "mongoose";

export type AnalysisStatus = "pending" | "in_progress" | "completed" | "failed";

export interface IAnalysis extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  description: string;
  targetMarket?: string;
  language: "fr" | "en";
  status: AnalysisStatus;
  results: {
    market?: Record<string, unknown>;
    competitors?: Record<string, unknown>;
    risks?: Record<string, unknown>;
    bmc?: Record<string, unknown>;
    synthesis?: Record<string, unknown>;
    roadmap?: Record<string, unknown>;
  };
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const analysisSchema = new Schema<IAnalysis>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
    },
    targetMarket: {
      type: String,
    },
    language: {
      type: String,
      enum: ["fr", "en"],
      default: "fr",
    },
    status: {
      type: String,
      enum: ["pending", "in_progress", "completed", "failed"],
      default: "pending",
    },
    results: {
      type: Schema.Types.Mixed,
      default: {},
    },
    errorMessage: {
      type: String,
    },
  },
  { timestamps: true }
);

export const Analysis = model<IAnalysis>("Analysis", analysisSchema);
