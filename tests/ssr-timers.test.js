'use strict'

// Server-side rendering must leave nothing running. This file runs without a DOM, like tests/ssr.test.js.
const { test } = require('node:test')
const assert = require('node:assert/strict')

// Notes the timers that get started and keeps them from holding the process, and with it the
// whole test run, open.
const started = []
for (const name of ['setInterval', 'setTimeout']) {
    const original = globalThis[name]
    globalThis[name] = (...args) => {
        started.push(name)
        const timer = original(...args)
        timer.unref()
        return timer
    }
}

const { createSSRApp, h } = require('vue')
const { renderToString } = require('@vue/server-renderer')
const lib = require('../dist/vue3-flip-countdown.common.js')

test('rendering on the server starts no timer', async () => {
    for (let request = 1; request <= 3; request++) {
        const markup = await renderToString(createSSRApp({ render: () => h(lib.Countdown, { deadline: '2999-12-31 23:59:59' }) }))
        assert.match(markup, /^<div class="flip-clock"/)
    }
    assert.deepEqual(started, [])
})
