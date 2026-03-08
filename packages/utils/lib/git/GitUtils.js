import { makeList } from "../inquirer.js";
import { getGitPlatform, Gitee, Github, log } from "../index.js";
import { getGitOwn, getGitLogin } from "./GitServer.js";

async function initGitServer() {
  let platform = getGitPlatform();
  if (!platform) {
    platform = await makeList({
      message: "请选择Git平台",
      choices: [
        { name: "GitHub", value: "github" },
        { name: "Gitee", value: "gitee" },
      ],
    });
  }
  log.verbose("platform", platform);
  let gitAPI;
  if (platform === "github") {
    gitAPI = new Github();
  } else {
    gitAPI = new Gitee();
  }
  gitAPI.saveGitPlatform(platform);
  await gitAPI.init();
  return gitAPI;
}

async function initGitType(gitAPI) {
  let gitOwn = getGitOwn();
  let gitLogin = getGitLogin();
  // log.info('login', gitLogin);
  if (!gitLogin && !gitOwn) {
    const user = await gitAPI.getUser();
    const orgs = await gitAPI.getOrg();
    // log.verbose("user", user);
    // log.verbose("orgs", orgs);
    // 用户选择仓库类型
    if (!gitOwn) {
      gitOwn = await makeList({
        message: "please select Repo type?",
        choices: [
          { name: "User", value: "user" },
          { name: "Organization", value: "org" },
        ],
      });
      log.verbose("gitOwn", gitOwn);
    }
    if (gitOwn === "user") {
      gitLogin = user?.login;
    } else {
      const orgList = orgs.map((item) => ({
        name: item.login,
        value: item.login,
      }));
      gitLogin = await makeList({
        message: "please select organization?",
        choices: orgList,
      });
    }

    log.info("gitLogin", gitLogin);
  }
  gitAPI.saveGitOwn(gitOwn);
  gitAPI.saveGitLogin(gitLogin);
  if (!gitLogin || !gitOwn) {
    throw new Error('未获取到用户的git登录名? 请使用 "lavida commit --clear" 清除缓存后重试');
  }
  return gitLogin;
}

async function createRemoteRepo(gitAPI, name) {
  await gitAPI.createRepo(name);
}

export { initGitServer, initGitType, createRemoteRepo };
