// Runs the tests on other versions of Vue than the one in devDependencies.
//
//   npm run test:vue                    the oldest Vue the package supports and one of each minor
//   npm run test:vue -- 3.2.0 3.4.38    the versions named
//
// Each version gets a copy of dist, types and tests in a temporary directory, with that Vue
// installed next to it; the working tree stays as it is. Needs the npm registry.
import { execSync, spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const versions = process.argv.slice(2).length ? process.argv.slice(2) : ['3.2.0', '3.2.47', '3.3.13', '3.4.38']

// Exact versions only: the name goes into a directory name and into a command line.
const unknown = versions.filter((version) => !/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(version))
if (unknown.length) {
    console.error(`Not a version of Vue: ${unknown.join(', ')}. Name exact versions, such as 3.2.0 or 3.6.0-rc.1.`)
    process.exit(1)
}

execSync('npm run build', { cwd: root, stdio: 'inherit' })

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

        try {
            execSync('npm install --no-audit --no-fund --no-package-lock --loglevel=error', { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'] })
        } catch (error) {
            failed++
            console.log(`vue ${version}: could not be installed`)
            continue
        }
        // The TAP reporter, whatever this version of Node writes by default: the lines below are read from it.
        const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-timeout=60000'], { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
        const output = `${run.stdout || ''}${run.stderr || ''}`
        const count = (name) => (output.match(new RegExp(`^# ${name} (\\d+)`, 'm')) || [])[1]
        console.log(`vue ${version}: ${count('pass')} passed, ${count('fail')} failed, ${count('skipped')} skipped`)
        if (run.status !== 0) {
            failed++
            // Each test that failed, with what it reports up to the next test.
            const lines = output.split('\n')
            const report = []
            lines.forEach((line, i) => {
                if (/^not ok /.test(line)) {
                    const next = lines.findIndex((other, j) => j > i && /^(not )?ok |^# |^1\.\./.test(other))
                    report.push(...lines.slice(i, next === -1 ? i + 40 : Math.min(next, i + 40)))
                }
            })
            console.log(report.join('\n') || output.slice(-4000))
        }
    } finally {
        // Right after the tests a file can still be in use on Windows.
        rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
}
process.exit(failed ? 1 : 0)
