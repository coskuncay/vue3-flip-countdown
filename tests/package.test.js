'use strict'

// What the package looks like to the tools that consume it.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { pathToFileURL } = require('node:url')
const { execSync } = require('node:child_process')
const acorn = require('acorn')

const root = path.join(__dirname, '..')
const pkg = require('../package.json')
const dist = (name) => path.join(root, 'dist', name)

test('keeps the entry points of 0.1.x and adds an ES module, types and a stylesheet', () => {
    assert.equal(pkg.main, 'dist/vue3-flip-countdown.common.js')
    for (const file of [pkg.main, pkg.module, pkg.types, pkg.unpkg, pkg.jsdelivr]) {
        assert.ok(fs.existsSync(path.join(root, file)), `${file} is missing`)
    }
    for (const file of ['vue3-flip-countdown.common.js', 'vue3-flip-countdown.umd.js', 'vue3-flip-countdown.umd.min.js', 'vue3-flip-countdown.css']) {
        assert.ok(fs.existsSync(dist(file)), `${file} is missing`)
    }
})

test('publishes the builds, the types, the readme and the changelog, and nothing else', (t) => {
    if (!fs.existsSync(path.join(root, 'src', 'Countdown.vue'))) {
        t.skip('not in the repository')
        return
    }
    const [{ files }] = JSON.parse(execSync('npm pack --dry-run --json --ignore-scripts', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
    assert.deepEqual(files.map((file) => file.path).sort(), [
        'CHANGELOG.md',
        'README.md',
        'dist/vue3-flip-countdown.common.js',
        'dist/vue3-flip-countdown.css',
        'dist/vue3-flip-countdown.esm.js',
        'dist/vue3-flip-countdown.umd.js',
        'dist/vue3-flip-countdown.umd.min.js',
        'package.json',
        'types/index.d.ts',
    ])
})

test('the CommonJS build loads without a DOM and exports what 0.1.x exported', () => {
    const lib = require(dist('vue3-flip-countdown.common.js'))
    assert.deepEqual(Object.keys(lib).sort(), ['Countdown', 'default', 'install'])
    assert.equal(lib.__esModule, true)
    assert.equal(typeof lib.default, 'function')
    assert.equal(lib.install, lib.default)
    assert.equal(lib.Countdown.name, 'vue3-flip-countdown')
    assert.deepEqual(lib.Countdown.emits, ['timeElapsed'])
})

test('the ES module build exports the same things', async () => {
    // Node only reads a .js file of this package as an ES module under another name.
    const copy = path.join(root, 'node_modules', '.vue3-flip-countdown-test', 'esm.mjs')
    fs.mkdirSync(path.dirname(copy), { recursive: true })
    fs.copyFileSync(dist('vue3-flip-countdown.esm.js'), copy)
    const lib = await import(pathToFileURL(copy).href)
    assert.deepEqual(Object.keys(lib).sort(), ['Countdown', 'default', 'install'])
    assert.equal(lib.install, lib.default)
    assert.equal(lib.Countdown.name, 'vue3-flip-countdown')
})

test('the UMD builds expose the global of 0.1.x', () => {
    for (const file of ['vue3-flip-countdown.umd.js', 'vue3-flip-countdown.umd.min.js']) {
        const page = { Vue: require('vue') }
        vm.runInNewContext(fs.readFileSync(dist(file), 'utf8'), page)
        const lib = page['vue3-flip-countdown']
        assert.deepEqual(Object.keys(lib).sort(), ['Countdown', 'default', 'install'], file)
        assert.equal(lib.Countdown.name, 'vue3-flip-countdown', file)
        assert.equal(lib.default, lib.install, file)
    }
})

test('the default export can stand in for the module, whichever of the two a tool hands out', async () => {
    const copy = path.join(root, 'node_modules', '.vue3-flip-countdown-test', 'esm.mjs')
    fs.mkdirSync(path.dirname(copy), { recursive: true })
    fs.copyFileSync(dist('vue3-flip-countdown.esm.js'), copy)
    const esm = await import(pathToFileURL(copy).href)
    const cjs = require(dist('vue3-flip-countdown.common.js'))
    // What Node gives for `import x from` of the CommonJS build, and what a bundler gives for the ES module.
    for (const x of [cjs, cjs.default, esm.default]) {
        assert.equal(typeof x.install, 'function')
        assert.equal(x.install, x.default)
        assert.equal(x.Countdown.name, 'vue3-flip-countdown')
        assert.equal(x.install.length, 1)
    }
    assert.equal(cjs.default.Countdown, cjs.Countdown)
    assert.equal(esm.default.Countdown, esm.Countdown)
})

test('the props of 0.1.x are still there, with the same types and defaults', () => {
    const { props } = require(dist('vue3-flip-countdown.common.js')).Countdown
    const describe = (prop) => [prop.type.name, typeof prop.default === 'function' ? 'function' : prop.default]
    assert.match(props.deadline.default, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/)
    delete props.deadline
    assert.deepEqual(Object.fromEntries(Object.entries(props).map(([name, prop]) => [name, describe(prop)])), {
        deadlineISO: ['String', undefined],
        deadlineDate: ['Date', undefined],
        countdownSize: ['String', undefined],
        labelSize: ['String', undefined],
        stop: ['Boolean', undefined],
        countUp: ['Boolean', false],
        flipAnimation: ['Boolean', true],
        showDays: ['Boolean', true],
        showHours: ['Boolean', true],
        showMinutes: ['Boolean', true],
        showSeconds: ['Boolean', true],
        showLabels: ['Boolean', true],
        labels: ['Object', 'function'],
        mainColor: ['String', '#EC685C'],
        secondFlipColor: ['String', 'function'],
        mainFlipBackgroundColor: ['String', '#222222'],
        secondFlipBackgroundColor: ['String', '#393939'],
        labelColor: ['String', '#222222'],
    })
})

test('every bundle is plain ES2015, so bundlers that do not transpile dependencies can read it', () => {
    acorn.parse(fs.readFileSync(dist('vue3-flip-countdown.esm.js'), 'utf8'), { ecmaVersion: 2015, sourceType: 'module' })
    for (const file of ['vue3-flip-countdown.common.js', 'vue3-flip-countdown.umd.js', 'vue3-flip-countdown.umd.min.js']) {
        acorn.parse(fs.readFileSync(dist(file), 'utf8'), { ecmaVersion: 2015, sourceType: 'script' })
    }
})

test('the component is compiled for production', () => {
    // The development mode of the compiler names its placeholder comments, which changes the markup.
    for (const file of ['vue3-flip-countdown.esm.js', 'vue3-flip-countdown.common.js', 'vue3-flip-countdown.umd.js', 'vue3-flip-countdown.umd.min.js']) {
        const code = fs.readFileSync(dist(file), 'utf8')
        assert.ok(!code.includes('"v-if"'), file)
        assert.ok(code.includes('data-v-3d37764e'), file)
    }
})

test('only vue is imported, and nothing else is bundled in', () => {
    const esm = fs.readFileSync(dist('vue3-flip-countdown.esm.js'), 'utf8')
    assert.deepEqual([...esm.matchAll(/from\s*["']([^"']+)["']/g)].map((match) => match[1]), ['vue'])
    assert.ok(fs.statSync(dist('vue3-flip-countdown.umd.min.js')).size < 20 * 1024)
})

test('the stylesheet file is the one the bundles inject', () => {
    const css = fs.readFileSync(dist('vue3-flip-countdown.css'), 'utf8').trim()
    assert.ok(css.includes('.flip-clock[data-v-3d37764e]'))
    for (const file of ['vue3-flip-countdown.esm.js', 'vue3-flip-countdown.common.js', 'vue3-flip-countdown.umd.js', 'vue3-flip-countdown.umd.min.js']) {
        assert.ok(fs.readFileSync(dist(file), 'utf8').includes(JSON.stringify(css).slice(1, -1)), file)
    }
})
