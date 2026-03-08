import { GitServer } from "./GitServer.js";
import axios from "axios";
import log from "../log.js";

const BASE_URL = "https://api.github.com";

class Github extends GitServer {
  constructor() {
    super();
    this.service = axios.create({
      baseURL: BASE_URL,
      timeout: 5000,
    });

    this.service.interceptors.request.use(
      (config) => {
        config.headers["Accept"] = `application/vnd.github+json`;
        config.headers["X-GitHub-Api-Version"] = `2022-11-28`;
        config.headers["Authorization"] = `Bearer ${this.token}`;
        return config;
      },
      (error) => Promise.reject(error),
    );
    this.service.interceptors.response.use(
      (response) => response.data,
      (error) => Promise.reject(error),
    );
  }

  get(url, params, headers) {
    return this.service({
      url,
      params: params,
      method: "get",
      headers,
    });
  }

  post(url, data, headers) {
    return this.service({
      url,
      data,
      method: "post",
      headers,
    });
  }

  searchRepositories(params) {
    return this.get("/search/repositories", params);
  }

  searchCode(params) {
    return this.get("/search/code", params);
  }

  getTags(full_name, params) {
    return this.get(`/repos/${full_name}/tags`, params);
  }

  getRepoUrl(fullName) {
    // return `https://github.com/${fullName}.git`;
    return `git@github.com:${fullName}.git`;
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
    const repo = await this.getRepo(this.login, name);
    if (!repo) {
      log.verbose("仓库不存在，创建远程仓库");
      if (this.own === "user") {
        return this.post(`/user/repos`, { name });
      } else {
        return this.post(`/orgs/${this.login}/repos`, { name });
      }
    } else {
      log.verbose("仓库存在，back仓库");
      return repo;
    }
  }
}

export default Github;
