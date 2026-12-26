// Runs the tests on other versions of Vue than the one in devDependencies.
//
//   npm run test:vue                    the oldest Vue the package supports and one of each minor
//   npm run test:vue -- 3.2.0 3.4.38    the versions named
//
// Each version gets a copy of dist, types and tests in a temporary directory, with that Vue
// installed next to it; the working tree stays as it is. Needs the npm registry.
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const versions = process.argv.slice(2).length ? process.argv.slice(2) : ['3.2.0', '3.2.47', '3.3.13', '3.4.38']
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'

execFileSync(npm, ['run', 'build'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' })

let failed = 0
for (const version of versions) {
    const dir = mkdtempSync(path.join(tmpdir(), `vue3-flip-countdown-vue-${version}-`))
    try {
        for (const name of ['dist', 'types', 'tests']) {
            cpSync(path.join(root, name), path.join(dir, name), { recursive: true })
        }
        // The package as it is, with this Vue and what the tests load in the place of the dev dependencies.
        const { jsdom, acorn, typescript } = pkg.devDependencies
        const devDependencies = { vue: version, '@vue/server-renderer': version, jsdom, acorn, typescript }
        writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ ...pkg, scripts: {}, devDependencies }, null, 2))
        // The declarations of an old Vue do not pass the library check of a current TypeScript.
        // What counts here is whether the declarations of this package work with them.
        const tsconfig = path.join(dir, 'tests', 'types', 'tsconfig.json')
        writeFileSync(tsconfig, readFileSync(tsconfig, 'utf8').replace('"skipLibCheck": false', '"skipLibCheck": true'))

        execFileSync(npm, ['install', '--no-audit', '--no-fund', '--no-package-lock', '--loglevel=error'], { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' })
        const run = spawnSync(process.execPath, ['--test', '--test-timeout=60000'], { cwd: dir, encoding: 'utf8' })
        const output = run.stdout + run.stderr
        const count = (name) => (output.match(new RegExp(`^# ${name} (\\d+)`, 'm')) || [])[1]
        console.log(`vue ${version}: ${count('pass')} passed, ${count('fail')} failed, ${count('skipped')} skipped`)
        if (run.status !== 0) {
            failed++
            console.log(output.split('\n').filter((line) => /^not ok /.test(line)).join('\n') || output.slice(-2000))
        }
    } finally {
        rmSync(dir, { recursive: true, force: true })
    }
}
process.exit(failed ? 1 : 0)
