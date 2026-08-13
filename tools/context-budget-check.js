#!/usr/bin/env node

const fs = require("fs")
const path = require("path")

const WORKSPACE = path.resolve(__dirname, "..")
const KIB = 1024
const BUDGETS = [
  { file: "AGENTS.md", maxBytes: 10 * KIB, group: "startup" },
  { file: "internal_docs/00_INDEX.md", maxBytes: 10 * KIB, group: "startup" },
  { file: "internal_docs/CURRENT_TASK.md", maxBytes: 20 * KIB, group: "startup" },
  { file: "miniprogram/pkg/base/hunter_center/hunter_center.js", maxBytes: 91500, group: "hotspot" },
  { file: "miniprogram/pkg/base/hunter_center/hunter_center.wxml", maxBytes: 32 * KIB, group: "hotspot" },
  { file: "miniprogram/pkg/base/hunter_center/hunter_center.wxss", maxBytes: 44 * KIB, group: "hotspot" }
]
const STARTUP_TOTAL_MAX_BYTES = 30 * KIB
const SOURCE_FILE_MAX_BYTES = 100 * KIB
const SOURCE_ROOTS = ["miniprogram", "cloudfunctions", "admin-web/src"]
const SOURCE_EXTENSIONS = new Set([".js", ".wxml", ".wxss"])
const SOURCE_SKIP_DIRECTORIES = new Set(["node_modules", "miniprogram_npm", "dist"])
const REQUIRED_ARCHIVES = [
  "internal_docs/99_HANDOFF_LOGS/2026-08-07_AGENTS_瘦身前完整归档.md",
  "internal_docs/99_HANDOFF_LOGS/2026-08-07_CURRENT_TASK_瘦身前完整归档.md",
  "internal_docs/99_HANDOFF_LOGS/2026-08-08_AI_开发提速阶段记录.md"
]

function formatBytes(bytes) {
  return `${bytes} B (${(bytes / KIB).toFixed(1)} KiB)`
}

function collectSourceFiles(directoryPath, output) {
  if (!fs.existsSync(directoryPath)) return
  for (const entry of fs.readdirSync(directoryPath, { withFileTypes: true })) {
    const entryPath = path.join(directoryPath, entry.name)
    if (entry.isDirectory()) {
      if (!SOURCE_SKIP_DIRECTORIES.has(entry.name)) collectSourceFiles(entryPath, output)
      continue
    }
    if (SOURCE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) output.push(entryPath)
  }
}

function main() {
  let startupTotal = 0
  let failures = 0
  BUDGETS.forEach(item => {
    const filePath = path.join(WORKSPACE, item.file)
    if (!fs.existsSync(filePath)) {
      failures += 1
      console.error(`FAIL missing ${item.file}`)
      return
    }
    const bytes = fs.statSync(filePath).size
    if (item.group === "startup") startupTotal += bytes
    if (bytes > item.maxBytes) {
      failures += 1
      console.error(`FAIL ${item.file} ${formatBytes(bytes)} > ${formatBytes(item.maxBytes)}`)
      return
    }
    console.log(`PASS ${item.file} ${formatBytes(bytes)} / ${formatBytes(item.maxBytes)}`)
  })

  if (startupTotal > STARTUP_TOTAL_MAX_BYTES) {
    failures += 1
    console.error(`FAIL startup-total ${formatBytes(startupTotal)} > ${formatBytes(STARTUP_TOTAL_MAX_BYTES)}`)
  } else {
    console.log(`PASS startup-total ${formatBytes(startupTotal)} / ${formatBytes(STARTUP_TOTAL_MAX_BYTES)}`)
  }

  const sourceFiles = []
  SOURCE_ROOTS.forEach(root => collectSourceFiles(path.join(WORKSPACE, root), sourceFiles))
  sourceFiles.forEach(filePath => {
    const bytes = fs.statSync(filePath).size
    if (bytes <= SOURCE_FILE_MAX_BYTES) return
    failures += 1
    const relativePath = path.relative(WORKSPACE, filePath).split(path.sep).join("/")
    console.error(`FAIL source-hotspot ${relativePath} ${formatBytes(bytes)} > ${formatBytes(SOURCE_FILE_MAX_BYTES)}`)
  })
  if (!sourceFiles.some(filePath => fs.statSync(filePath).size > SOURCE_FILE_MAX_BYTES)) {
    console.log(`PASS source-hotspots files=${sourceFiles.length} max=${formatBytes(SOURCE_FILE_MAX_BYTES)}`)
  }

  REQUIRED_ARCHIVES.forEach(relativePath => {
    if (fs.existsSync(path.join(WORKSPACE, relativePath))) {
      console.log(`PASS archive ${relativePath}`)
      return
    }
    failures += 1
    console.error(`FAIL missing archive ${relativePath}`)
  })

  console.log(`SUMMARY budgets=${BUDGETS.length + 2} archives=${REQUIRED_ARCHIVES.length} failures=${failures}`)
  if (failures) process.exitCode = 1
}

main()
