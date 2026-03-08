#!/usr/bin/env node
"use strict";

import importLocal from "import-local";
import { log } from "@lavida/utils";
// import { fileURLToPath } from 'node:url'
import entry from "../lib/index.js";
import { filename } from "dirname-filename-esm";

const __filename = filename(import.meta);

if (importLocal(__filename)) {
  log.info("cli", "使用本地 cli-imooc 版本");
} else {
  entry(process.argv.slice(2));
}
