import path from "node:path";
import { execa } from "execa";

const CLI = path.join(__dirname, "../bin/cli.js");

const bin =
  () =>
  (...args) =>
    execa(CLI, args);

// 运行错误的命令
test("run error command", async () => {
  const { stderr } = await bin()("iii");
  expect(stderr).toContain("未知的命令 iii");
});

// 测试help 命令不报错
test("should not throw error when use --help", async () => {
  let error = null;
  try {
    await bin()("--help");
  } catch (e) {
    error = e;
  }
  expect(error).toBe(null);
});

// 测试 version 正确显示
test("show correct version", async () => {
  const { stdout } = await bin()("-V");
  expect(stdout).toContain(require("../package.json").version);
});

// 测试是否正确开启 debug 模式
test("open debug mode", async () => {
  let error = null;
  try {
    await bin()("-d");
  } catch (e) {
    error = e.message;
  }
  expect(error).toContain("launch debug mode");
});
