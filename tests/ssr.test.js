'use strict'

// Server-side rendering (#6). This file runs without a DOM, like a server does.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { JSDOM } = require('jsdom')
const { createSSRApp, h, resolveComponent } = require('vue')
const { renderToString } = require('@vue/server-renderer')
const lib = require('../dist/vue3-flip-countdown.common.js')

const deadline = '2999-12-31 23:59:59'

// Parses markup without giving the process a document.
const parse = (markup) => new JSDOM(markup).window.document.body

test('can be loaded and rendered where there is no document', async () => {
    assert.equal(typeof document, 'undefined')
    const markup = await renderToString(createSSRApp({ render: () => h(lib.Countdown, { deadline, mainColor: 'red' }) }))
    const root = parse(markup).firstElementChild

    assert.equal(root.className, 'flip-clock')
    assert.equal(root.getAttribute('style'), '--74563187:red;--67c89d8f:red;--2d4d4d0a:#222222;--03f557d4:#222222;--26359bf9:#393939;')
    assert.deepEqual([...root.querySelectorAll('.flip-clock__slot')].map((label) => label.textContent), ['Days', 'Hours', 'Minutes', 'Seconds'])
    assert.equal(root.querySelectorAll('.flip-clock__piece').length, 4)
    assert.ok(root.hasAttribute('data-v-3d37764e'))
    assert.equal(root.querySelectorAll('*').length, 32)
    assert.equal(root.querySelectorAll('[data-v-3d37764e]').length, 32, 'every element carries the scope of the stylesheet')
    assert.equal(parse(markup).querySelectorAll('[id]').length, 0, 'ids are only set in the browser')
})

test('the server shows placeholders, never a time that the browser would have to correct', async () => {
    for (const flipAnimation of [true, false]) {
        const markup = await renderToString(createSSRApp({ render: () => h(lib.Countdown, { deadline, flipAnimation }) }))
        const root = parse(markup)
        const shown = [...root.querySelectorAll('.flip-card__top, .no-animation__card')].map((card) => card.textContent)
        const values = [...root.querySelectorAll('[data-value]')].map((card) => card.getAttribute('data-value'))
        assert.deepEqual(shown, ['00', '00', '00', '00'])
        assert.deepEqual(values, Array(flipAnimation ? 12 : 0).fill('00'))
    }
})

test('the plugin registers the component in every app, one per request', async () => {
    for (let request = 1; request <= 3; request++) {
        const app = createSSRApp({ render: () => h(resolveComponent('vue3-flip-countdown'), { deadline }) })
        app.use(lib.default)
        assert.equal(parse(await renderToString(app)).querySelectorAll('.flip-clock__piece').length, 4, `request ${request}`)
    }
})
