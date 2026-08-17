import dotenv from "dotenv";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, "../.env") });

const { default: connectDB } = await import("../config/db.js");
const { runJobIngestion, getIngestionStatus } = await import("../services/job-ingestion.service.js");

async function main() {
  console.log("=== Manual Multi-API Job Sync ===");
  await connectDB();

  console.log("Starting ingestion from Remotive, Arbeitnow, Jobicy, Greenhouse, and Lever...");
  const result = await runJobIngestion({ force: true });
  console.log("Sync Result:", JSON.stringify(result, null, 2));

  const status = await getIngestionStatus();
  console.log("Database Stats:", JSON.stringify(status.db, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error("Sync failed:", err);
  process.exit(1);
});
