import mongoose from "mongoose";
import { env } from "../../../shared/env.js";

/** MongoDB's error code for a collection that does not exist yet. */
const NAMESPACE_NOT_FOUND = 26;

export const connectDB = async () => {
  await mongoose.connect(env("MONGODB_URL"), { serverSelectionTimeoutMS: 10000 });
  console.log("[resume] mongodb connected");
};

export const disconnectDB = () => mongoose.connection.close();

export const dbHealthy = () => mongoose.connection.readyState === 1;

/**
 * False only when the boot check below found the old unique userId_1 index.
 * Before the check runs, or when it cannot tell, the library counts as
 * migrated, so no upload is refused on a guess. Checked once at boot: after
 * running the migration, restart this service to clear it.
 */
let libraryMigrated = true;

/** Read by lib/resumeStore.js, which refuses a second resume before anything is charged while this is false. */
export const resumeLibraryMigrated = () => libraryMigrated;

/**
 * Several resumes per account need the old one-resume-per-user index gone.
 * Logs loudly instead of refusing to boot: everything except adding a second
 * resume still works, and the fix is one command plus a restart.
 */
export const warnIfResumeLibraryNotMigrated = async () => {
  try {
    const indexes = await mongoose.connection.db.collection("resumes").indexes();

    libraryMigrated = !indexes.some((index) => index.name === "userId_1" && index.unique);

    if (!libraryMigrated) {
      console.error(
        "[resume] the resumes collection still has the unique userId_1 index, so a second resume per account " +
          "will be refused. Run once: cd backend && node scripts/migrate-resume-library.mjs, then restart this service"
      );
    }
  } catch (error) {
    // Unknown counts as migrated (the flag keeps its default), so nothing is blocked wrongly.
    // A brand-new database has no resumes collection yet: nothing to migrate.
    if (error?.code !== NAMESPACE_NOT_FOUND) {
      console.warn(`[resume] could not check whether the resume library migration has run: ${error.message}`);
    }
  }
};
