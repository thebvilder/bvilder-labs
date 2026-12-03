import fs from "fs/promises";
import path from "path";
import {
  getAllExperiments,
  getAllJournalEntries,
  getAllProjects,
  getAllResearch,
} from "../src/lib/content";

async function main() {
  const projects = await getAllProjects({ includeDrafts: true });
  const research = await getAllResearch({ includeDrafts: true });
  const experiments = await getAllExperiments({ includeDrafts: true });
  const journal = await getAllJournalEntries({ includeDrafts: true });

  // Verify every screenshot referenced by projects exists in public/
  for (const project of projects) {
    for (const shot of project.screenshots) {
      const assetPath = path.join(process.cwd(), "public", shot.src.replace(/^\/+/, ""));
      try {
        await fs.access(assetPath);
      } catch {
        throw new Error(
          `Missing screenshot asset for project "${project.slug}": ${shot.src} (expected at ${assetPath})`
        );
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        status: "ok",
        projects: projects.length,
        research: research.length,
        experiments: experiments.length,
        journal: journal.length,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error("Content validation failed:", error);
  process.exit(1);
});
