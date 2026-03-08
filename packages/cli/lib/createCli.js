import { log } from "@lavida/utils";
import { program } from "commander";
import { dirname } from "dirname-filename-esm";
import path from "node:path";
import fsExtra from "fs-extra";
import semver from "semver";
import chalk from "chalk";

const __dirname = dirname(import.meta);
const pkgPath = path.resolve(__dirname, "../package.json");

const pkg = fsExtra.readJsonSync(pkgPath);

let LOWEST_NODE_VERSION = "14.0.0";

function checkNodeVersion() {
  log.verbose("node version", process.version);
  if (!semver.gte(process.version, LOWEST_NODE_VERSION)) {
    throw new Error(chalk.red(`lavida cli 需要安装 node.js ${LOWEST_NODE_VERSION}及以上版本`));
  }
}

function preAction() {
  //检查node版本
  checkNodeVersion();
}

export default function createCLI() {
  log.info("version", pkg.version);
  program
    .name(Object.keys(pkg.bin)[0])
    .usage("<command> [options]")
    .version(pkg.version)
    .option("-d, --debug", "是否开始调试模式", false)
    .hook("preAction", preAction);

  program.on("option:debug", function () {
    if (program.opts().debug) {
      log.verbose("debug", "launch debug mode");
    }
  });

  program.on("command:*", function (obj) {
    log.error("未知的命令 " + obj[0]);
  });

  return program;
}
