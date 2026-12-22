import {readdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'

const suites = readdirSync('scripts').filter(name => name.endsWith('.test.js')).sort()
const run = spawnSync(process.execPath, [
  '--test', '--test-concurrency=2', ...suites.map(name => 'scripts/' + name), 'crm-preview/demo.test.js'
], {stdio:'inherit'})
if (run.error) throw run.error
process.exitCode = run.status ?? 1
