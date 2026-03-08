import createInitFactory from "@lavida/init";
import createInstallFactory from "@lavida/install";
import createLintFactory from "@lavida/lint";
import createCommitCommand from "@lavida/commit";
import createCLI from "./createCli.js";
import "./exception.js";

export default function entry(argv) {
  const program = createCLI();

  createInitFactory(program);

  createInstallFactory(program);

  createLintFactory(program);

  createCommitCommand(program);

  program.parse(process.argv);
}
