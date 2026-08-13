#!/usr/bin/env node

const fs = require("fs")
const path = require("path")
const { spawnSync } = require("child_process")

const WORKSPACE = path.resolve(__dirname, "..")
const CHECKABLE_EXTENSIONS = new Set([".js", ".json", ".wxml", ".wxss"])
const SKIP_DIRECTORIES = new Set([".git", "node_modules", "miniprogram_npm"])
const WXML_VOID_TAGS = new Set([
  "image",
  "input",
  "icon",
  "progress",
  "checkbox",
  "radio",
  "slider",
  "switch",
  "live-player",
  "live-pusher",
  "camera",
  "map",
  "canvas",
  "video"
])

function printUsage() {
  console.log(`用法：
  node tools/batch-check.js <文件或目录...>
  node tools/batch-check.js --changed
  node tools/batch-check.js --tests <文件或目录...>
  node tools/batch-check.js --forbid <正则> --search-root <目录> <文件或目录...>

检查内容：
  .js    node --check
  .json  JSON.parse
  .wxml  标签嵌套与闭合
  .wxss  纳入 git diff --check
  --tests   额外执行 tools/tests 下全部 .test.js
  --forbid  在 search-root 中扫描禁止残留的正则引用

示例：
  node tools/batch-check.js miniprogram/pkg/base/hunter_center miniprogram/pkg/base/components/profile-settings-panel
  node tools/batch-check.js --tests miniprogram/pkg/base/services/profile-view-model.js
  node tools/batch-check.js --changed
  node tools/batch-check.js --forbid "profile-settings-page" --search-root miniprogram/pkg/base/hunter_center miniprogram/pkg/base/hunter_center
`)
}

function parseArgs(argv) {
  const options = {
    changed: false,
    tests: false,
    forbid: "",
    searchRoot: "",
    targets: []
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === "--changed") {
      options.changed = true
      continue
    }
    if (arg === "--tests") {
      options.tests = true
      continue
    }
    if (arg === "--forbid") {
      options.forbid = argv[index + 1] || ""
      index += 1
      continue
    }
    if (arg === "--search-root") {
      options.searchRoot = argv[index + 1] || ""
      index += 1
      continue
    }
    if (arg === "--help" || arg === "-h") {
      printUsage()
      process.exit(0)
    }
    if (arg.startsWith("--")) {
      throw new Error(`未知参数：${arg}`)
    }
    options.targets.push(arg)
  }

  if (options.forbid && !options.searchRoot) {
    throw new Error("使用 --forbid 时必须同时提供 --search-root")
  }
  if (!options.changed && !options.targets.length) {
    throw new Error("请提供文件/目录，或使用 --changed")
  }
  return options
}

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: WORKSPACE,
    encoding: "utf8",
    windowsHide: true,
    ...options
  })
}

function assertInsideWorkspace(inputPath) {
  const absolutePath = path.resolve(WORKSPACE, inputPath)
  const relativePath = path.relative(WORKSPACE, absolutePath)
  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    throw new Error(`路径超出项目目录：${inputPath}`)
  }
  return absolutePath
}

function toWorkspacePath(absolutePath) {
  return path.relative(WORKSPACE, absolutePath).split(path.sep).join("/")
}

function collectPath(absolutePath, output) {
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`路径不存在：${toWorkspacePath(absolutePath)}`)
  }

  const stat = fs.statSync(absolutePath)
  if (stat.isDirectory()) {
    const directoryName = path.basename(absolutePath)
    if (SKIP_DIRECTORIES.has(directoryName)) return
    for (const entry of fs.readdirSync(absolutePath, { withFileTypes: true })) {
      if (entry.isDirectory() && SKIP_DIRECTORIES.has(entry.name)) continue
      collectPath(path.join(absolutePath, entry.name), output)
    }
    return
  }

  if (CHECKABLE_EXTENSIONS.has(path.extname(absolutePath).toLowerCase())) {
    output.add(absolutePath)
  }
}

function readChangedPaths() {
  const result = run("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all"])
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || "读取 Git 状态失败").trim())
  }

  const paths = []
  const records = String(result.stdout || "").split("\0").filter(Boolean)
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index]
    const status = record.slice(0, 2)
    let filePath = record.slice(3)
    if (status.includes("R") || status.includes("C")) {
      filePath = records[index + 1] || filePath
      index += 1
    }
    if (status.includes("D")) continue
    paths.push(filePath)
  }
  return paths
}

function checkJavaScript(filePath) {
  const result = run(process.execPath, ["--check", filePath])
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || "JS 语法错误").trim())
  }
}

function checkJson(filePath) {
  const content = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "")
  JSON.parse(content)
}

function checkWxml(filePath) {
  const source = fs.readFileSync(filePath, "utf8")
    .replace(/<!--[\s\S]*?-->/g, "")
  const tagPattern = /<\/?([A-Za-z][\w:-]*)(?:\s[^<>]*?)?\s*\/?>/g
  const stack = []
  let match

  while ((match = tagPattern.exec(source))) {
    const rawTag = match[0]
    const tagName = match[1]
    const isClosing = rawTag.startsWith("</")
    const isSelfClosing = /\/\s*>$/.test(rawTag) || WXML_VOID_TAGS.has(tagName)

    if (isClosing) {
      if (WXML_VOID_TAGS.has(tagName)) continue
      const lastTag = stack.pop()
      if (lastTag !== tagName) {
        throw new Error(`WXML 标签不匹配：期望 </${lastTag || "无"}>，实际 </${tagName}>`)
      }
      continue
    }

    if (!isSelfClosing) stack.push(tagName)
  }

  if (stack.length) {
    throw new Error(`WXML 标签未闭合：<${stack[stack.length - 1]}>`)
  }
}

function checkForbiddenReference(patternText, searchRoot) {
  let pattern
  try {
    pattern = new RegExp(patternText)
  } catch (error) {
    throw new Error(`禁止引用正则无效：${error.message}`)
  }

  const rootPath = assertInsideWorkspace(searchRoot)
  const files = new Set()
  collectPath(rootPath, files)
  const matches = []
  for (const filePath of files) {
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/)
    lines.forEach((line, index) => {
      pattern.lastIndex = 0
      if (pattern.test(line)) {
        matches.push(`${toWorkspacePath(filePath)}:${index + 1}: ${line.trim()}`)
      }
    })
  }
  if (matches.length) {
    throw new Error(`发现禁止残留引用：\n${matches.slice(0, 30).join("\n")}`)
  }
}

function checkDiff(paths) {
  const chunkSize = 80
  for (let index = 0; index < paths.length; index += chunkSize) {
    const chunk = paths.slice(index, index + chunkSize)
    const result = run("git", ["diff", "--check", "--", ...chunk])
    if (result.status !== 0) {
      throw new Error((result.stderr || result.stdout || "git diff --check 失败").trim())
    }
  }
}

function runUnitTests() {
  const testsRoot = path.join(WORKSPACE, "tools", "tests")
  if (!fs.existsSync(testsRoot)) return []
  const testFiles = fs.readdirSync(testsRoot)
    .filter(fileName => fileName.endsWith(".test.js"))
    .sort()
  const failures = []
  for (const fileName of testFiles) {
    const testPath = path.join(testsRoot, fileName)
    const result = run(process.execPath, [testPath])
    if (result.status === 0) {
      console.log(`PASS test tools/tests/${fileName}`)
      continue
    }
    const message = (result.stderr || result.stdout || "测试失败").trim()
    failures.push(`tools/tests/${fileName}\n${message}`)
    console.error(`FAIL test tools/tests/${fileName}\n${message}`)
  }
  return failures
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  const targetPaths = [
    ...options.targets,
    ...(options.changed ? readChangedPaths() : [])
  ]
  const files = new Set()

  for (const targetPath of targetPaths) {
    collectPath(assertInsideWorkspace(targetPath), files)
  }

  const sortedFiles = [...files].sort((left, right) => left.localeCompare(right))
  if (!sortedFiles.length) {
    console.log("没有需要检查的 JS、JSON、WXML 或 WXSS 文件。")
    return
  }

  const failures = []
  let jsCount = 0
  let jsonCount = 0
  let wxmlCount = 0
  let wxssCount = 0

  for (const filePath of sortedFiles) {
    const extension = path.extname(filePath).toLowerCase()
    try {
      if (extension === ".js") {
        checkJavaScript(filePath)
        jsCount += 1
      } else if (extension === ".json") {
        checkJson(filePath)
        jsonCount += 1
      } else if (extension === ".wxml") {
        checkWxml(filePath)
        wxmlCount += 1
      } else if (extension === ".wxss") {
        wxssCount += 1
      }
      console.log(`PASS ${toWorkspacePath(filePath)}`)
    } catch (error) {
      failures.push(`${toWorkspacePath(filePath)}\n${error.message}`)
      console.error(`FAIL ${toWorkspacePath(filePath)}\n${error.message}`)
    }
  }

  try {
    checkDiff(sortedFiles.map(toWorkspacePath))
    console.log("PASS git diff --check")
  } catch (error) {
    failures.push(error.message)
    console.error(`FAIL git diff --check\n${error.message}`)
  }

  if (options.forbid) {
    try {
      checkForbiddenReference(options.forbid, options.searchRoot)
      console.log(`PASS forbidden reference /${options.forbid}/`)
    } catch (error) {
      failures.push(error.message)
      console.error(`FAIL forbidden reference\n${error.message}`)
    }
  }

  if (options.tests) {
    failures.push(...runUnitTests())
  }

  console.log(`SUMMARY js=${jsCount} json=${jsonCount} wxml=${wxmlCount} wxss=${wxssCount} failures=${failures.length}`)
  if (failures.length) process.exitCode = 1
}

try {
  main()
} catch (error) {
  console.error(`ERROR ${error.message}`)
  printUsage()
  process.exitCode = 1
}
