import fse from "fs-extra";
import path from "node:path";
import { pathExistsSync } from "path-exists";
import { log, makeList, makeInput } from "@lavida/utils";
import ora from "ora";
import ejs from "ejs";
import { glob, globSync } from "glob";

function getCacheFilePath(targetPath, template) {
  return path.resolve(targetPath, "node_modules", template.npmName, "template");
}

function getPluginFilePath(targetPath, template) {
  return path.resolve(targetPath, "node_modules", template.npmName, "plugins", "index.js");
}

function copyFile(targetPath, template, installDir) {
  const originFile = getCacheFilePath(targetPath, template);
  // console.log(originFile)
  // console.log(pathExistsSync(originFile))
  const fileList = fse.readdirSync(originFile);
  const spinner = ora("正在拷贝文件").start();
  fileList.map((file) => {
    fse.copySync(`${originFile}/${file}`, `${installDir}/${file}`);
  });
  spinner.stop();
  log.success("模版拷贝成功");
}

async function ejsRender(targetPath, installDir, template, name) {
  log.verbose("ejsRender", installDir, template);
  const { ignore } = template;
  const pluginPath = getPluginFilePath(targetPath, template);
  let data = {};
  if (pathExistsSync(pluginPath)) {
    const pluginFn = (await import(pluginPath)).default;
    const api = { makeList, makeInput };
    data = await pluginFn(api);
  }
  const ejsData = {
    data: {
      name, // 项目模版名称
      ...data,
    },
  };
  const files = globSync("**", {
    cwd: installDir,
    nodir: true,
    ignore: [...ignore, "**/node_modules/**"],
  });
  files.forEach((file) => {
    const filePath = path.resolve(installDir, file);
    log.verbose("filePath", filePath);
    ejs.renderFile(filePath, ejsData, {}, (err, file) => {
      if (!err) {
        fse.writeFileSync(filePath, file);
      } else {
        log.error(err);
      }
    });
  });
}

export default async function installTemplate(selectedTemplate, opts) {
  const { force = false } = opts;
  const { targetPath, name, template } = selectedTemplate;
  const rootDir = process.cwd();
  fse.ensureDirSync(targetPath);
  const installDir = path.resolve(`${rootDir}/${name}`);
  if (pathExistsSync(installDir)) {
    if (!force) {
      log.error(`当前目录下已存在 ${installDir} 文件夹`);
      return;
    } else {
      fse.removeSync(installDir);
      fse.ensureDirSync(installDir);
    }
  } else {
    fse.ensureDirSync(installDir);
  }
  copyFile(targetPath, template, installDir);
  await ejsRender(targetPath, installDir, template, name);
}
