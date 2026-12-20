// VS Code can open the folder as "c:\..." while Node resolves "C:\...". Vitest then loads twice and crashes.
import { spawnSync } from 'node:child_process'
const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase())
const run = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--dir', 'src', ...process.argv.slice(2)], { cwd, stdio: 'inherit' })
process.exit(run.status ?? 1)
