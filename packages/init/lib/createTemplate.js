import { makeList, makeInput, log, getLatestVersion, request, printErrorLog } from "@lavida/utils";
import { homedir } from "node:os";
import path from "node:path";

const ADD_TYPE_PROJECT = "project";
const ADD_TYPE_PAGE = "page";
//  项目模版
/*const ADD_TEMPLATE = [
  {
    name: "vue3项目模版",
    value: "template-vue3",
    npmName: "@lavida/vue-template",
    version: "1.0.1",
  },
  {
    name: "react19项目模版",
    value: "template-react19",
    npmName: "@lavida/react-template",
    version: "1.0.1",
  },
  {
    name: "vue-element-admin项目模版",
    value: "template-vue-element-admin",
    npmName: "@lavida/vue-element-admin-template",
    version: "1.0.1",
  },
];*/
// 模版类型
const ADD_TYPE = [
  {
    name: "项目",
    value: ADD_TYPE_PROJECT,
  },
  {
    name: "页面",
    value: ADD_TYPE_PAGE,
  },
];
// 缓存文件目录
const TEMP_HOME = ".cli-imooCache";

// 选择项目类型
function getAddType() {
  return makeList({
    choices: ADD_TYPE,
    message: "请选择初始化类型",
    defaultValue: ADD_TYPE_PROJECT,
  });
}

// 项目名称
function getAddName() {
  return makeInput({
    message: "输入项目名称",
    defaultValue: "",
    validate(v) {
      if (v.length > 0) {
        return true;
      }
      return "项目名称必须输入";
    },
  });
}

// 选择项目模版
function getAddTemplate(ADD_TEMPLATE) {
  return makeList({
    choices: ADD_TEMPLATE,
    message: "请选择项目模版",
  });
}

function getAddTeam(team) {
  return makeList({
    choices: team.map((_) => ({ name: _, value: _ })),
    message: "请选择团队",
  });
}

// 安装缓存目录
function makeTargetPath() {
  return path.resolve(`${homedir()}/${TEMP_HOME}`, "addTemplate");
}

// API 获取项目模版信息
async function getTemplateFromAPI() {
  try {
    const data = await request({
      url: "/v1/project",
      method: "GET",
    });
    log.verbose("template ", data);
    return data;
  } catch (e) {
    printErrorLog(e);
    return null;
  }
}

export default async function createTemplate(name, opts) {
  const ADD_TEMPLATE = await getTemplateFromAPI();
  if (!ADD_TEMPLATE) {
    throw new Error("项目模版不存在! ");
  }
  const { type = null, template = null } = opts;
  let addType, addName, selectedTemplate;
  if (type) {
    addType = type;
  } else {
    addType = await getAddType();
  }
  log.verbose("addType", addType);
  if (addType === ADD_TYPE_PROJECT) {
    if (name) {
      addName = name;
    } else {
      addName = await getAddName();
    }
    log.verbose("addName", addName);
    if (template) {
      selectedTemplate = ADD_TEMPLATE.find((tpl) => tpl.value === template);
      if (!selectedTemplate) {
        throw new Error(`项目模版 ${template} 不存在`);
      }
    } else {
      let teamList = ADD_TEMPLATE.map((_) => _.team);
      teamList = [...new Set(teamList)];
      const selectedTeam = await getAddTeam(teamList);
      const $_ADD_TEMPLATE = ADD_TEMPLATE.filter(
        (itemTemplate) => itemTemplate.team === selectedTeam,
      );
      const addTemplate = await getAddTemplate($_ADD_TEMPLATE);
      log.verbose("addTemplate", addTemplate);
      selectedTemplate = ADD_TEMPLATE.find((t) => t.value === addTemplate);
    }
    log.verbose("selected模版: ", selectedTemplate);
    // 获取最新版本号
    const latestVersion = await getLatestVersion(selectedTemplate.npmName);
    log.verbose("latestVersion", latestVersion);
    selectedTemplate.version = latestVersion;
    const targetPath = makeTargetPath();
    return {
      type: addType,
      name: addName,
      template: selectedTemplate,
      targetPath,
    };
  } else {
    throw new Error(`创建的项目类型 ${addType} 不存在,不支持`);
  }
}
