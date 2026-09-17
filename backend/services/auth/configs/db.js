import mongoose from "mongoose";
import { env } from "../../../shared/env.js";

export const connectDb = async () => {
  // Let the caller decide what to do on failure instead of logging and
  // pretending the service is healthy with no database.
  await mongoose.connect(env("MONGODB_URL"), {
    serverSelectionTimeoutMS: 10_000,
  });

  console.log("[auth] mongodb connected");
};

export const disconnectDb = () => mongoose.connection.close();

export const dbHealthy = () => mongoose.connection.readyState === 1;
