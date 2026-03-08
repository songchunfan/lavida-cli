import { GitServer } from "./GitServer.js";
import axios from "axios";
import log from "../log.js";

const BASE_URL = "https://gitee.com/api/v5";

class Gitee extends GitServer {
  constructor() {
    super();
    this.service = axios.create({
      baseURL: BASE_URL,
      timeout: 50000,
    });
    this.service.interceptors.response.use(
      (response) => {
        return response.data;
      },
      (error) => {
        log.info("Error", error.status);
        return Promise.reject(error);
      },
    );
  }

  get(url, params, headers) {
    return this.service({
      url,
      params: {
        ...params,
        access_token: this.token,
      },
      method: "get",
      headers,
    });
  }

  post(url, data, headers) {
    return this.service({
      url,
      data,
      params: {
        access_token: this.token,
      },
      method: "post",
      headers,
    });
  }

  searchRepositories(params) {
    return this.get("https://so.gitee.com/v1/search/widget/wong1slagnlmzwvsu5ya", params);
  }

  getTags(full_name, params) {
    // x-extends/vxe-table
    // https://gitee.com/api/v5/repos/{owner}/{repo}/tags
    return this.get(`/repos/${full_name}/tags`, params);
  }

  getRepoUrl(fullName) {
    return `https://gitee.com/${fullName}.git`;
  }

  getUser() {
    return this.get(`/user`);
  }

  getOrg() {
    return this.get(`/user/orgs`);
  }

  getRepo(owner, repo) {
    return this.get(`/repos/${owner}/${repo}`).catch((err) => null);
  }

  async createRepo(name) {
    // 检查远程仓库是否存在，如果存在 跳过创建
    const repo = await this.getRepo(this.login, name);
    if (!repo) {
      log.verbose("仓库不存在，创建远程仓库");
      if (this.own === "user") {
        return this.post(`/user/repos`, { name });
      } else {
        return this.post(`/orgs/${this.login}/repos`, { name });
      }
    }
    log.verbose("仓库已存在，返回仓库");
    return repo;
  }
}

export default Gitee;
