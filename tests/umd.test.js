'use strict'

// The UMD builds in a page that loads Vue and the package with script tags, as the README shows.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { JSDOM, VirtualConsole } = require('jsdom')

const dist = (name) => fs.readFileSync(path.join(__dirname, '..', 'dist', name), 'utf8')
const vue = fs.readFileSync(require.resolve('vue/dist/vue.global.js'), 'utf8')

// A page of its own, with what it writes to the console.
function open(body = '') {
    const output = []
    const virtualConsole = new VirtualConsole()
    for (const level of ['error', 'warn', 'jsdomError']) {
        virtualConsole.on(level, (...args) => output.push(args.map(String).join(' ')))
    }
    const { window } = new JSDOM(`<!doctype html><html><head></head><body>${body}</body></html>`, { runScripts: 'outside-only', virtualConsole })
    return { window, output }
}

for (const file of ['vue3-flip-countdown.umd.js', 'vue3-flip-countdown.umd.min.js']) {
    test(`${file} works from script tags, as in the README`, async () => {
        const { window, output } = open('<div id="app"><vue3-flip-countdown deadline="2999-12-31 23:59:59"></vue3-flip-countdown></div>')
        try {
            window.eval(vue)
            window.eval(dist(file))
            window.eval("Vue.createApp({}).use(window['vue3-flip-countdown']).mount('#app')")
            await window.Vue.nextTick()

            const { document } = window
            const cards = [...document.querySelectorAll('.flip-clock__piece')].map((piece) => piece.querySelector('b').textContent)
            assert.match(cards.join(':'), /^\d{6}:\d\d:\d\d:\d\d$/, 'shows the time left until the year 2999')
            assert.equal(document.head.querySelectorAll('style[data-vue3-flip-countdown]').length, 1)
            assert.deepEqual(output, [])
        } finally {
            window.close()
        }
    })
}

test('the minified build is minified', () => {
    assert.ok(dist('vue3-flip-countdown.umd.min.js').length < 0.75 * dist('vue3-flip-countdown.umd.js').length)
})

test('loads in a document that has no head', () => {
    const { window } = open()
    try {
        window.document.head.remove()
        window.eval(vue)
        window.eval(dist('vue3-flip-countdown.umd.js'))
        assert.equal(typeof window['vue3-flip-countdown'].install, 'function')
    } finally {
        window.close()
    }
})
