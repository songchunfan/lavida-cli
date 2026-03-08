"use strict";
import path from "node:path";
import fs from "node:fs";
import fse from "fs-extra";
import ora from "ora";
import { run } from "jest";
import Mocha from "mocha";
import { ESLint } from "eslint";
import { execa } from "execa";
import Command from "@lavida/command";
import { log, printErrorLog, makeList } from "@lavida/utils";
import vueConfig from "./eslint/vueConfig.js";

/**
 * examples:
 * lavida lint
 *
 * */
class LintCommand extends Command {
  // TODO

  get command() {
    return "lint";
  }

  get description() {
    return "lint project";
  }

  get options() {
    return [];
  }

  extractESLint(resultText, type) {
    const problems = /[0-9]+ problems/;
    const errors = /([0-9]+) errors/;
    const warnings = /([0-9]+) warnings/;
    switch (type) {
      case "problems":
        return resultText.match(problems)[0].match(/[0-9]+/)[0];
      case "errors":
        return resultText.match(errors)[0].match(/[0-9]+/)[0];
      case "warnings":
        return resultText.match(warnings)[0].match(/[0-9]+/)[0];
      default:
        return null;
    }
  }

  parseESLineResult(resultText) {
    const problems = this.extractESLint(resultText, "problems");
    const errors = this.extractESLint(resultText, "errors");
    const warnings = this.extractESLint(resultText, "warnings");
    return {
      problems: +problems || 0,
      errors: +errors || 0,
      warnings: +warnings || 0,
    };
  }

  async eslint() {
    const spinner = ora(`正在安装依赖 ...`).start();
    // 1. eslint
    // 准备工作，安装依赖
    try {
      await execa("npm", ["install", "-D", "eslint-config-airbnb-base@15.0.0"]);
      await execa("npm", ["install", "-D", "eslint-plugin-vue@9.33.0"]);
    } catch (e) {
      printErrorLog(e);
    } finally {
      spinner.stop();
    }
    log.info("正在执行eslint检查");
    // 执行工作，执行eslint
    const cwd = process.cwd();
    const eslint = new ESLint({ cwd, overrideConfig: vueConfig });
    const results = await eslint.lintFiles(["src/**/*.js", "src/**/*.vue"]);
    const formatter = await eslint.loadFormatter("stylish");
    const resultText = formatter.format(results);
    console.log(resultText);
    const eslintResult = this.parseESLineResult(resultText);
    log.verbose("eslintResult", eslintResult);
    log.success(
      "eslint检查完毕",
      "错误：" + eslintResult.errors,
      ",警告：" + eslintResult.warnings,
    );
    // "devDependencies": {
    //     "eslint-config-airbnb-base": "^15.0.0",
    //     "eslint-plugin-import": "^2.27.5",
    //     "eslint-plugin-vue": "^9.33.0"
    // }
  }

  async autoTest() {
    const cwd = process.cwd();
    let testMode;
    const imoocConfigFile = path.resolve(cwd, ".cli-imooc");
    let config;
    if (fs.existsSync(imoocConfigFile)) {
      config = fse.readJsonSync(imoocConfigFile);
      console.log(config);
      testMode = config.testMode;
      if (!testMode) {
        testMode = await makeList({
          message: "请选择自动化测试方法",
          choices: [
            { name: "jest", value: "jest" },
            { name: "mocha", value: "mocha" },
          ],
        });
        config.testMode = testMode;
        fse.writeJsonSync(imoocConfigFile, config);
      }
    } else {
      testMode = await makeList({
        message: "请选择自动化测试方法",
        choices: [
          { name: "jest", value: "jest" },
          { name: "mocha", value: "mocha" },
        ],
      });
      fse.writeJsonSync(imoocConfigFile, {
        testMode,
      });
    }

    if (testMode === "jest") {
      // 2. jest/mocha
      log.info("jest测试执行");
      await run("test");
      log.success("jest测试执行完毕");
    } else {
      log.info("自动执行 mocha 测试执行");
      const mochaInstance = new Mocha();
      mochaInstance.addFile(path.resolve(cwd, "__tests__/mocha_test.js"));
      mochaInstance.run(() => {
        log.success("mocha测试执行完毕");
      });
    }
  }

  async action() {
    log.verbose("lint");
    await this.eslint();

    await this.autoTest();
  }

  preAction() {
    // console.log("pre");
  }

  postAction() {
    // console.log("post");
  }
}

function LintFactory(instance) {
  return new LintCommand(instance);
}

export default LintFactory;
