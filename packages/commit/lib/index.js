"use strict";
import ora from "ora";
import { homedir } from "node:os";
import Command from "@lavida/command";
import fse from "fs-extra";
import fs from "node:fs";
import path from "node:path";
import SimpleGit from "simple-git";
import semver from "semver";
import {
  log,
  Github,
  Gitee,
  makeList,
  makeInput,
  printErrorLog,
  getGitPlatform,
  initGitServer,
  initGitType,
  clearCache,
  createRemoteRepo,
} from "@lavida/utils";

const CACHE_DIR = ".cli-imooCache";
const FILE_GIT_PLATFORM = ".git_platform";

class CommitCommand extends Command {
  get command() {
    return "commit";
  }

  get description() {
    return "commit project";
  }

  get options() {
    return [
      ["-c, --clear", "清空缓存", false],
      ["-p, --publish", "发布", false]
    ];
  }

  async action([{ clear, publish }]) {
    log.verbose("params", clear, publish)
    if (clear) {
      clearCache();
    }
    await this.createRemoteRepo();

    await this.initLocal();

    await this.commit();

    if (publish) {
      await this.publish()
    }
  }

  //  阶段1：创建远程仓库
  async createRemoteRepo() {
    // 1 实例化 git 对象
    this.gitAPI = await initGitServer();
    // 2 仓库类型选择
    const repoType = await initGitType(this.gitAPI);
    // 3 创建远程仓库
    const dir = process.cwd();
    const pkg = fse.readJsonSync(path.resolve(dir, "package.json"));
    this.name = pkg.name;
    this.version = pkg.version || "1.0.0";
    await createRemoteRepo(this.gitAPI, pkg.name);
    // 4 生成.gitignore
    const gitIgnorePath = path.resolve(dir, ".gitignore");
    if (!fs.existsSync(gitIgnorePath)) {
      fs.writeFileSync(
        gitIgnorePath,
        `
        # Logs
        logs
        *.log
        npm-debug.log*
        yarn-debug.log*
        yarn-error.log*
        pnpm-debug.log*
        lerna-debug.log*
        
        node_modules
        dist
        dist-ssr
        *.local
        
        # Editor directories and files
        .vscode/*
        !.vscode/extensions.json
        .idea
        .DS_Store
        *.suo
        *.ntvs*
        *.njsproj
        *.sln
        *.sw?
      `,
      );
    }
  }

  // 阶段2：git本地初始化
  async initLocal() {
    // 生成 git remote 地址
    const remoteUrl = this.gitAPI.getRepoUrl(`${this.gitAPI.login}/${this.name}`);

    this.git = SimpleGit(process.cwd());
    // 判断当前目录是否git初始化
    const gitDir = path.resolve(process.cwd(), ".git");
    if (!fs.existsSync(gitDir)) {
      // 实现git 初始化
      await this.git.init();
      log.success("完成git初始化");
    }
    const remotes = await this.git.getRemotes();
    // console.log(remotes);
    // 判断是否添加远程仓库
    if (!remotes.find((remote) => remote.name === "origin")) {
      this.git.addRemote("origin", remoteUrl);
      log.success("添加 git remote 成功：", remoteUrl);

      // 检查未提交代码
      await this.checkNotCommitted();
      // 检查是否存在远程 main 分支
      const tags = await this.git.listRemote(["--refs"]);
      log.verbose("listRemote", tags);
      if (tags.indexOf("refs/heads/main") >= 0) {
        log.verbose("拉取远程仓库");
        await this.pullRemoteRepo("main", {
          '--allow-unrelated-histories': null
        });
      } else {
        log.verbose("推送本地至远端");
        await this.pushRemoteRepo("main");
      }
    }
  }

  // 阶段3：代码自动化提交
  async commit() {
    // 自动生成版本号
    await this.getCorrectVersion();
    await this.checkStash();
    await this.checkConflicted();
    await this.checkNotCommitted();
    await this.checkoutBranch(this.branch);
    await this.pullRemoteMainAndBranch();

    await this.pushRemoteRepo(this.branch);
  }

  // 阶段4：代码发布
  async publish() {
    await this.checkTag()
    await this.checkoutBranch("main")
    await this.mergeBranchToMain()
    await this.pushRemoteRepo("main")
    await this.deleteLocalBranch();
    await this.deleteRemoteBranch();
  }

  async deleteLocalBranch() {
    log.info("开始删除本地分支", this.branch);
    await this.git.deleteLocalBranch(this.branch);
    log.success("删除本地分支成功", this.branch);
  }

  async deleteRemoteBranch() {
    log.info("开始删除远程分支", this.branch);
    await this.git.push(["origin", "--delete", this.branch]);
    log.success("删除远程分支成功", this.branch);
  }

  async mergeBranchToMain() {
    log.info('开始合并代码', `[${this.branch}] -> [main]`);
    await this.git.mergeFromTo(this.branch, 'main');
    log.success('代码合并成功', `[${this.branch}] -> [main]`);
  }

  async checkTag() {
    log.info("获取远程 tag 列表")
    const tag = `release/${this.version}`
    const tagList = await this.getRemoteBranchList("release")
    // console.log(tag, tagList);
    if (tagList.includes(this.version)) {
      log.info("远程 tag 已存在", tag);
      await this.git.push(["origin", `:refs/tags/${tag}`]);
      log.success("远程 tag 已删除", tag);
    }
    const localTagList = await this.git.tags();
    // console.log(localTagList)
    if (localTagList.all.includes(tag)) {
      log.info("本地 tag 已存在", tag);
      await this.git.tag(["-d", tag]);
      log.success("本地 tag 已删除", tag);
    }
    await this.git.addTag(tag);
    log.success("本地 tag 创建成功", tag);
    await this.git.pushTags("origin")
    log.success("远程 tag 推送成功", tag);
  }

  async pullRemoteMainAndBranch() {
    log.info(`合并 [main] -> [${this.branch}]`);
    await this.pullRemoteRepo("main");
    log.success("合并远程 [main] 分支成功");
    log.info("检查远程分支");
    const remoteBranchList = await this.getRemoteBranchList();
    if (remoteBranchList.indexOf(this.version) > 0) {
      log.info(`合并 [${this.branch}] -> [${this.branch}]`);
      await this.pullRemoteRepo(this.branch);
      log.success(`合并远程 [${this.branch}] 分支成功`);
      await this.checkConflicted();
    } else {
      log.success(`不存在远程分支 [${this.branch}]`);
    }
  }

  async pullRemoteRepo(branch = "main", options = {}) {
    log.info(`同步远程的 [${branch}] 分支代码`);
    await this.git.pull("origin", branch, options).catch((error) => {
      log.error("git pull origin "+branch, error.message);
      if (error.message.indexOf("Could\'t find remote of main") > 0) {
        log.warn("获取远程[main]分支失败");
      }
      process.exit(0);
    });
  }

  async checkoutBranch(branchName) {
    const localBranchList = await this.git.branchLocal();
    // console.log(localBranchList);
    if (localBranchList.all.indexOf(branchName) >= 0) {
      await this.git.checkout(branchName);
    } else {
      await this.git.checkoutLocalBranch(branchName);
    }
    log.success(`本地分支切换到${branchName}`);
  }

  async checkConflicted() {
    log.info("代码冲突检查");
    const status = await this.git.status();
    if (status.conflicted.length > 0) {
      throw new Error("当前代码存在冲突，请手动处理合并后再试试");
    }
    log.success("代码冲突检查通过", "code conflict check passed");
  }

  async checkStash() {
    log.info("检查 stash List 记录");
    const stashList = await this.git.stashList();
    if (stashList.all.length > 0) {
      await this.git.stash(["pop"]);
      log.success("stash pop 成功");
    }
  }

  async getCorrectVersion() {
    log.info("获取代码分支");
    const remoteBranchList = await this.getRemoteBranchList("release");
    // console.log(remoteBranchList);
    let releaseVersion = null;
    if (remoteBranchList && remoteBranchList.length > 0) {
      releaseVersion = remoteBranchList[0];
    }
    const devVersion = this.version;
    console.log(releaseVersion, devVersion);
    if (!releaseVersion) {
      this.branch = `dev/${devVersion}`;
    } else if (semver.gt(devVersion, releaseVersion)) {
      log.info("当前版本号大于线上版本号", `${devVersion} > ${releaseVersion}`);
      this.branch = `dev/${devVersion}`;
    } else {
      log.info("线上版本号 >= 当前版本号", `${devVersion} <= ${releaseVersion}`);
      const incType = await makeList({
        message: "自动升级版本, 请选择升级类型",
        defaultValue: "patch",
        choices: [
          {
            name: `升级(to upgrade major)主要版本号 [${releaseVersion} -> ${semver.inc(releaseVersion, "major")}]`,
            value: "major",
          },
          {
            name: `升级(to upgrade minor)次要版本号 [${releaseVersion} -> ${semver.inc(releaseVersion, "minor")}]`,
            value: "minor",
          },
          {
            name: `升级(to upgrade patch)补丁版本号 [${releaseVersion} -> ${semver.inc(releaseVersion, "patch")}]`,
            value: "patch",
          },
        ],
      });

      const incVersion = semver.inc(releaseVersion, incType);
      this.branch = `dev/${incVersion}`;
      this.version = incVersion;
      this.syncVersionPackageJson();
    }
    log.success("代码分支获取成功", `${this.branch}`);
  }

  syncVersionPackageJson() {
    const dir = process.cwd();
    const pkgPath = path.resolve(dir, "package.json");
    const pkg = fse.readJsonSync(pkgPath);
    if (pkg && pkg.version !== this.version) {
      pkg.version = this.version;
      fse.writeJsonSync(pkgPath, pkg, { spaces: 2 });
    }
  }

  async getRemoteBranchList(type) {
    const remoteList = await this.git.listRemote(["--refs"]);
    let reg;
    if (type === "release") {
      reg = /.+?refs\/tags\/release\/(\d+\.\d+\.\d+)/g;
    } else {
      reg = /.+?refs\/tags\/dev\/(\d+\.\d+\.\d+)/g;
    }
    return remoteList
      .split("\n")
      .map((remote) => {
        const match = reg.exec(remote);
        reg.lastIndex = 0;
        // console.log(match);
        if (match && semver.valid(match[1])) {
          return match[1];
        }
      })
      .filter((version) => version)
      .sort((a, b) => {
        if (semver.lte(b, a)) {
          if (a === b) return 0;
          return -1;
        }
        return 1;
      });
  }

  async checkNotCommitted() {
    // git status
    let status = await this.git.status();
    // log.info('status', status)
    if (status.not_added.length > 0 ||
      status.created.length>0 ||
      status.deleted.length>0 ||
      status.modified.length > 0 ||
      status.renamed.length > 0
    ) {
      log.verbose("添加至暂存区", status);
      await this.git.add(status.not_added);
      await this.git.add(status.created);
      await this.git.add(status.deleted);
      await this.git.add(status.modified);
      await this.git.add(status.renamed.map(item => item.to));
      let message
      while (!message) {
        message = await makeInput({
          message: "请输入提交(commit)信息: ",
          defaultValue: "",
          validate(v) {
            if (v.length > 0) {
              return true;
            }
            return "必须输入提交信息";
          },
        });
      }
      await this.git.commit(message)
      log.success("本地 commit 提交成功")
    }
    /**
    status = await this.git.status();
    if (status.staged.length > 0) {
      log.verbose("提交本地仓库", status);
      let message;
      while (!message) {
        message = await makeInput({
          message: "请输入提交(commit) 信息?",
        });
      }
      await this.git.commit(message, status.staged, function cb(err, commitResult) {
        if (err) {
          printErrorLog(err);
        } else {
          log.success("本地 commit 提交成功");
          return commitResult;
        }
      });
    }
    */
  }

  async pushRemoteRepo(branchName) {
    log.info(`推送代码至远程 [${branchName}] 分支`);
    await this.git.push("origin", branchName);
    log.success(`推送代码成功`);
  }
}

function CommitFactory(instance) {
  return new CommitCommand(instance);
}

export default CommitFactory;
