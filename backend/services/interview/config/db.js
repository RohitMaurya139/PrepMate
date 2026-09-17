import mongoose from "mongoose";
import { env } from "../../../shared/env.js";

export const connectDB = async () => {
  await mongoose.connect(env("MONGODB_URL"), { serverSelectionTimeoutMS: 10000 });
  console.log("[interview] mongodb connected");
};

export const disconnectDB = () => mongoose.connection.close();

export const dbHealthy = () => mongoose.connection.readyState === 1;
