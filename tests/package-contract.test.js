'use strict'

// What the package promises to the apps and tools that use it, beyond tests/package.test.js.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createRequire } = require('node:module')
const acorn = require('acorn')

const root = path.join(__dirname, '..')
const pkg = require('../package.json')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
const parse = (file) => acorn.parse(read(file), { ecmaVersion: 2015, sourceType: 'module' })

test('vue is a peer dependency, so the component runs on the Vue of the app (#5)', () => {
    assert.equal(pkg.dependencies, undefined, 'a dependency can be installed as a second copy of Vue')
    assert.deepEqual(pkg.peerDependencies, { vue: '^3.2.0 || ^3.6.0-0' })
})

test('the version is outside 0.1.x, so that "^0.1.6" stays on 0.1.6', () => {
    assert.doesNotMatch(pkg.version, /^0\.1\./)
})

test('every entry point is in a directory that is published', () => {
    for (const field of ['main', 'module', 'types', 'unpkg', 'jsdelivr']) {
        assert.ok(pkg.files.some((directory) => pkg[field].startsWith(`${directory}/`)), `${field}: ${pkg[field]} is not in ${pkg.files}`)
    }
})

test('every file can still be imported by its path: no exports map hides it', () => {
    // The package the way an app has it, as node_modules/vue3-flip-countdown.
    const app = fs.mkdtempSync(path.join(os.tmpdir(), 'vue3-flip-countdown-'))
    try {
        fs.mkdirSync(path.join(app, 'node_modules'))
        fs.symlinkSync(root, path.join(app, 'node_modules', pkg.name), 'junction')
        const { resolve } = createRequire(path.join(app, 'index.js'))
        const files = ['', '/package.json', '/dist/vue3-flip-countdown.common.js', '/dist/vue3-flip-countdown.umd.js', '/dist/vue3-flip-countdown.umd.min.js', '/dist/vue3-flip-countdown.esm.js', '/dist/vue3-flip-countdown.css']
        for (const file of files) {
            assert.ok(fs.existsSync(resolve(pkg.name + file)), pkg.name + file)
        }
    } finally {
        fs.rmSync(app, { recursive: true, force: true })
    }
})

test('the module entry is an ES module', () => {
    const exports = parse(pkg.module).body.filter((node) => node.type.startsWith('Export'))
    assert.ok(exports.length > 0, `${pkg.module} has no export statement`)
})

test('does not call itself free of side effects', () => {
    // Loading the module adds the stylesheet to the page, and the css file is imported for that
    // effect alone. With "sideEffects": false a bundler may leave both out.
    assert.notEqual(pkg.sideEffects, false)
})

test('uses nothing of Vue that Vue 3.2.0 does not have', () => {
    const imports = parse(pkg.module).body
        .filter((node) => node.type === 'ImportDeclaration' && node.source.value === 'vue')
        .flatMap((node) => node.specifiers.map((specifier) => (specifier.imported ? specifier.imported.name : '*')))
    // Every name in this list is exported by vue@3.2.0. Before adding one, check that it is:
    // the tests run on the Vue in devDependencies, which has more than the oldest Vue the package supports.
    assert.deepEqual(imports.sort(), [
        'Fragment', 'computed', 'createCommentVNode', 'createElementBlock', 'createElementVNode', 'getCurrentInstance',
        'normalizeClass', 'normalizeStyle', 'onActivated', 'onBeforeMount', 'onDeactivated', 'onMounted', 'onUnmounted',
        'onUpdated', 'openBlock', 'ref', 'renderList', 'toDisplayString', 'toRefs', 'vShow', 'watch', 'withDirectives',
    ])
})

test('the type declarations describe every prop, the event and the exports', () => {
    const types = read(pkg.types)
    const { Countdown } = require(path.join(root, pkg.main))
    const declared = [...types.matchAll(/^\s+(\w+): \{ type: PropType</gm)].map((match) => match[1])
    assert.deepEqual(declared.sort(), Object.keys(Countdown.props).sort())
    for (const event of Countdown.emits) {
        assert.match(types, new RegExp(`^\\s+${event}: \\(`, 'm'), event)
    }
    assert.match(types, /^export declare const Countdown: DefineComponent</m)
    assert.match(types, /^export declare const install: CountdownPlugin$/m)
    assert.match(types, /^export default install$/m)
})
