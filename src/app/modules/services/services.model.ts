import mongoose, { Schema, model, Types } from "mongoose";
import { IService } from "./services.interface";


const ServiceSchema: Schema<IService> = new Schema(
  {
    subject: { type: String, required: true },
    message: { type: String, required: true },
    document: [{ type: String }],
  },
  {
    timestamps: true, // automatically adds createdAt and updatedAt
  }
);

export const Service = model<IService>("Service", ServiceSchema);
