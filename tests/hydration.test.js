'use strict'

// Taking over server-rendered markup in the browser (#6).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { installDom } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')

installDom()
const clock = installClock('2030-06-15T10:00:00.250')

const { createCommentVNode, createSSRApp, h, KeepAlive, nextTick, withDirectives } = require('vue')
const { renderToString } = require('@vue/server-renderer')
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

    const warnings = []
    const app = create(warnings)
    app.mount(el)
    const digits = () => [...el.querySelectorAll('.flip-card__top')].map((b) => b.textContent).join(':')
    const pieces = [...el.querySelectorAll('.flip-clock__piece')]
    assert.deepEqual(pieces.map((piece) => piece.className), Array(4).fill('flip-clock__piece flip'), 'the flip from the server-rendered 00 is played')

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

    try {
        const app = view()
        app.config.warnHandler = () => {}
        app.mount(el)
        await nextTick()
        await nextTick()
        // Up to Vue 3.2.25 the markup of <KeepAlive> does not hydrate: Vue builds the content anew,
        // and the countdown is mounted like any other, without a flip.
        const played = el.querySelector('.flip-clock') === fromServer
        // the test before this one has let a second pass
        assert.match([...el.querySelectorAll('.flip-card__top')].map((b) => b.textContent).join(':'), /^01:02:03:0[34]$/)
        assert.deepEqual([...el.querySelectorAll('.flip-clock__piece')].map((piece) => piece.className), Array(4).fill(played ? 'flip-clock__piece flip' : 'flip-clock__piece flip flip--still'))
        app.unmount()
    } finally {
        el.remove()
    }
})

for (const [what, placeholder] of [['a comment', () => createCommentVNode('v-if')], ['a text', () => 'loading']]) {
    test(`a countdown that finds ${what} of the server in its place is mounted like any other`, async () => {
        // A `v-if` that is false on the server and true in the browser: the node that Vue hands
        // to the component is a comment (or a text). Vue throws it away and builds the countdown,
        // which was never on screen with 00: no flip, and the ids are in the first render.
        const deadline = '2030-06-16 12:03:04'
        const found = []
        const look = { mounted: (root) => found.push([...root.children].map((piece) => /^flip-card-[a-z]+-[0-9a-f-]{36}$/.test(piece.id)).join()) }
        const view = (inBrowser) => createSSRApp({ render: () => h('div', [inBrowser ? withDirectives(h(lib.Countdown, { deadline }), [[look]]) : placeholder()]) })
        const el = document.body.appendChild(document.createElement('div'))
        el.innerHTML = await renderToString(view(false))
        assert.equal(el.querySelector('.flip-clock'), null)

        const errors = []
        const app = view(true)
        app.config.warnHandler = () => {}
        app.config.errorHandler = (error) => errors.push(error.message)
        const error = console.error
        console.error = () => {}
        try {
            app.mount(el)
            await nextTick()
        } finally {
            console.error = error
        }
        try {
            assert.deepEqual(errors, [])
            assert.deepEqual(found, ['true,true,true,true'], 'in the mounted hook of a directive, which runs before that of the countdown')
            const pieces = [...el.querySelectorAll('.flip-clock__piece')]
            assert.equal(pieces.length, 4)
            assert.deepEqual(pieces.map((piece) => piece.className), Array(4).fill('flip-clock__piece flip flip--still'))
            // the tests before this one have let seconds pass
            assert.match(pieces.map((piece) => piece.querySelector('b').textContent).join(':'), /^01:02:03:0[0-4]$/)
        } finally {
            app.unmount()
            el.remove()
        }
    })
}
