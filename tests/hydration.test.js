'use strict'

// Taking over server-rendered markup in the browser (#6).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { installDom } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')

installDom()
const clock = installClock('2030-06-15T10:00:00.250')

const { createSSRApp, h, KeepAlive, nextTick } = require('vue')
const { renderToString } = require('vue/server-renderer')
const lib = require('../dist/vue3-flip-countdown.common.js')

const create = (warnings = []) => {
    const app = createSSRApp({ render: () => h(lib.Countdown, { deadline: '2030-06-16 12:03:04', labelColor: 'blue' }) })
    app.config.warnHandler = (message) => warnings.push(message)
    return app
}

test('hydrates server-rendered markup without a mismatch, then flips to the time left', async () => {
    const el = document.body.appendChild(document.createElement('div'))
    el.innerHTML = await renderToString(create())
    assert.equal(clock.timers, 0, 'no timer runs on the server')
    const elements = [...el.querySelectorAll('*')]

    let skipped = false
    Element.prototype.getAnimations = () => {
        skipped = true
        return []
    }
    const warnings = []
    const app = create(warnings)
    app.mount(el)
    delete Element.prototype.getAnimations
    assert.equal(skipped, false, 'the flip from the server-rendered 00 is played')
    const digits = () => [...el.querySelectorAll('.flip-card__top')].map((b) => b.textContent).join(':')
    const pieces = [...el.querySelectorAll('.flip-clock__piece')]

    assert.deepEqual(warnings, [])
    // Compared one by one: assert.deepEqual would compare what the elements look like, not which they are.
    const hydrated = [...el.querySelectorAll('*')]
    assert.ok(hydrated.length === elements.length && hydrated.every((element, i) => element === elements[i]), 'the server-rendered elements are reused')
    assert.equal(digits(), '00:00:00:00')

    await nextTick()
    assert.equal(digits(), '01:02:03:04')
    assert.deepEqual([...el.querySelectorAll('.flip-card__bottom')].map((b) => b.getAttribute('data-value')), ['01', '02', '03', '04'])
    assert.deepEqual([...el.querySelectorAll('.flip-card__back')].map((b) => b.getAttribute('data-value')), ['00', '00', '00', '00'])
    assert.deepEqual(pieces.map((piece) => piece.classList.contains('flip')), [true, true, true, true])
    assert.deepEqual(pieces.map((piece) => /^flip-card-(days|hours|minutes|seconds)-/.test(piece.id)), [true, true, true, true])

    clock.tick(1000)
    await nextTick()
    assert.equal(digits(), '01:02:03:03')
    assert.deepEqual(warnings, [])

})

test('inside <KeepAlive> too, the flip from the server-rendered 00 is played', async () => {
    // <KeepAlive> calls the activated hook when the component is mounted as well.
    const view = () => createSSRApp({ render: () => h(KeepAlive, null, { default: () => h(lib.Countdown, { deadline: '2030-06-16 12:03:04' }) }) })
    const el = document.body.appendChild(document.createElement('div'))
    el.innerHTML = await renderToString(view())
    const fromServer = el.querySelector('.flip-clock')

    let asked = 0
    Element.prototype.getAnimations = () => {
        asked++
        return []
    }
    try {
        const app = view()
        app.config.warnHandler = () => {}
        app.mount(el)
        await nextTick()
        await nextTick()
        // Up to Vue 3.2.25 the markup of <KeepAlive> does not hydrate: Vue builds the content anew,
        // and the countdown is mounted like any other.
        if (el.querySelector('.flip-clock') === fromServer) {
            assert.equal(asked, 0)
        }
        // the test before this one has let a second pass
        assert.match([...el.querySelectorAll('.flip-card__top')].map((b) => b.textContent).join(':'), /^01:02:03:0[34]$/)
        assert.deepEqual([...el.querySelectorAll('.flip-clock__piece')].map((piece) => piece.classList.contains('flip')), [true, true, true, true])
        app.unmount()
    } finally {
        delete Element.prototype.getAnimations
        el.remove()
    }
})
