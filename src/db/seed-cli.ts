import { statSync } from "node:fs";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
try {
  if (!args.length) {
    const { ensureDbReady } = await import("./init");
    await ensureDbReady(true);
    console.log("Database initialized and seeded successfully.");
  } else if (args.length === 2 && args[0] === "--photos-only" && isAbsolute(args[1]) && statSync(args[1], { throwIfNoEntry: false })?.isFile()) {
    // Select the explicit existing file before importing config or opening any client.
    process.env.DATABASE_URL = pathToFileURL(args[1]).href;
    const { addMissingDemoPhotos } = await import("./init");
    console.log(`Added photos to ${await addMissingDemoPhotos()} ordinary demo reports.`);
  } else {
    throw new Error("Invalid seed arguments.");
  }
} catch {
  console.error(args.length ? "Photos not updated. Use --photos-only <absolute path to an existing ordinary demo database>. Production and mixed databases are refused." : "Seed failed. Check the local database settings; demo seeding is disabled in production.");
  process.exitCode = 1;
}
