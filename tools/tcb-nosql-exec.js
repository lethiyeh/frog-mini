const { spawnSync } = require("child_process")

const envId = String(process.env.TCB_ENV_ID || "").trim()
const command = String(process.env.TCB_NOSQL_COMMAND || "").trim()
const cliPath = "C:\\Users\\Lenovo\\AppData\\Roaming\\npm\\node_modules\\@cloudbase\\cli\\bin\\tcb"

if (!envId || !command) {
  console.error("TCB_ENV_ID and TCB_NOSQL_COMMAND are required")
  process.exit(2)
}

try {
  JSON.parse(command)
} catch (error) {
  console.error(`Invalid TCB_NOSQL_COMMAND JSON: ${error.message}`)
  process.exit(2)
}

const result = spawnSync(process.execPath, [
  cliPath,
  "-e",
  envId,
  "db",
  "nosql",
  "execute",
  "--json",
  "--command",
  command
], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "pipe"]
})

if (result.stdout) process.stdout.write(result.stdout)
if (result.stderr) process.stderr.write(result.stderr)
process.exit(Number.isInteger(result.status) ? result.status : 1)
