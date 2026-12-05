import {
  DEFAULT_AUTHORIZED_TARGETS,
  DEFAULT_CLONES_DIR,
  DEFAULT_STATE_DIR,
  runStudioSync,
} from "./studio-sync-policy.mjs";

function main() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.length > 1) {
    console.error(
      JSON.stringify({
        status: "rejected",
        reason: "too_many_cli_arguments",
      })
    );
    process.exit(64);
  }

  for (const arg of rawArgs) {
    if (arg !== "--apply" && arg !== "--dry-run") {
      console.error(
        JSON.stringify({
          status: "rejected",
          reason: `unauthorized_cli_argument:${arg}`,
        })
      );
      process.exit(64);
    }
  }

  const applyMode = rawArgs[0] === "--apply";

  const report = runStudioSync({
    applyMode,
    stateDir: DEFAULT_STATE_DIR,
    clonesRoot: DEFAULT_CLONES_DIR,
    targets: DEFAULT_AUTHORIZED_TARGETS,
    allowLocalBareRemote: false,
  });

  console.log(JSON.stringify(report, null, 2));
}

main();
