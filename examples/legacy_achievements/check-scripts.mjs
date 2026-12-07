import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkScripts } from 'bedrock-cui/node'

// Check the behavior entry and its entire import graph. Node-only asset and
// preview utilities in scripts/ are not shipped to Minecraft.
const diagnostics = await checkScripts(path.dirname(fileURLToPath(import.meta.url)), { entry: 'scripts/index.js' })
for (const diagnostic of diagnostics) console.log(diagnostic)
console.log(diagnostics.length ? `${diagnostics.length} script type diagnostics (development aid; the pack build is independent).` : 'Script type checks passed.')
process.exitCode = diagnostics.length ? 1 : 0
