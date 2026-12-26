'use strict'

// What happens while the component is being mounted: the ids of the cards, which elements are
// taken for cards, and the timer of a countdown whose deadline arrives in that moment. Each
// test here fails on a one-line change of the component that the other tests let through.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { installDom } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')
const { DAY, text } = require('./helpers/deadline')

installDom()
const clock = installClock('2030-06-15T10:00:00.250')

const vue = require('vue')
const lib = require('../dist/vue3-flip-countdown.common.js')

const { createApp, h, nextTick, reactive, withDirectives } = vue

test('the ids of the first render are the ones the cards keep', async () => {
    const el = document.body.appendChild(document.createElement('div'))
    const ids = (root) => [...root.querySelectorAll('.flip-clock__piece')].map((piece) => piece.id)
    let first
    // runs while the root element is put together, before any mounted hook
    const directive = { beforeMount: (root) => { first = ids(root) } }
    const app = createApp({ render: () => withDirectives(h(lib.Countdown, { ref: 'countdown', deadline: text(DAY) }), [[directive]]) })
    const root = app.mount(el)
    try {
        assert.equal(first.length, 4)
        first.forEach((id) => assert.match(id, /^flip-card-[a-z]+-[0-9a-f-]{36}$/))
        assert.deepEqual(ids(el), first, 'after the mounted hook')
        assert.deepEqual(root.$refs.countdown.timeData.map((data) => data.elementId), first)

        clock.tick(1000)
        await nextTick()
        assert.deepEqual(ids(el), first, 'and after the next render')
    } finally {
        app.unmount()
        el.remove()
    }
})

test('a vnode that is rendered in several places at once has its ids in the first render everywhere', async () => {
    // Vue hands the later places a copy of the vnode with the element of the first one on it.
    // That element is in the page, but it is no markup from a server: its cards have ids.
    const el = document.body.appendChild(document.createElement('div'))
    const found = []
    const look = { mounted: (root) => found.push([...root.children].map((piece) => /^flip-card-[a-z]+-[0-9a-f-]{36}$/.test(piece.id)).join()) }
    let vnode
    const app = createApp({
        render: () => {
            vnode = vnode || withDirectives(h(lib.Countdown, { deadline: text(DAY + 5) }), [[look]])
            return h('div', [vnode, vnode, vnode])
        },
    })
    app.config.warnHandler = () => {}
    app.mount(el)
    try {
        assert.deepEqual(found, Array(3).fill('true,true,true,true'), 'in the mounted hook of a directive, which runs before that of the countdown')
        await nextTick()
        const pieces = [...el.querySelectorAll('.flip-clock__piece')]
        assert.equal(new Set(pieces.map((piece) => piece.id)).size, 12, 'every card has its own id')
        assert.equal(new Set(pieces.map((piece) => piece.id.slice(-36))).size, 3, 'and every countdown its own ending')
        assert.equal(el.querySelectorAll('.flip-clock__piece.flip.flip--still').length, 6, 'none of them flips from 00: they were not on screen before')
    } finally {
        app.unmount()
        el.remove()
    }
})

test('an element of the page inside the countdown is not taken for a card, whatever its class', async () => {
    // Only the elements that the component rendered itself are cards: those carry its scope attribute.
    const el = document.body.appendChild(document.createElement('div'))
    const foreign = document.createElement('span')
    foreign.className = 'flip-clock__piece'
    const directive = { beforeMount: (root) => { root.insertBefore(foreign, root.firstChild) } }
    const app = createApp({ render: () => withDirectives(h(lib.Countdown, { deadline: text(DAY + 5) }), [[directive]]) })
    app.mount(el)
    try {
        await nextTick()
        const cards = [...el.querySelectorAll('.flip-clock__piece')].filter((piece) => piece !== foreign)
        assert.equal(foreign.id, '')
        assert.deepEqual(cards.map((piece) => piece.id.replace(/-[0-9a-f-]{36}$/, '')), ['flip-card-days', 'flip-card-hours', 'flip-card-minutes', 'flip-card-seconds'])

        cards.forEach((piece) => piece.classList.remove('flip'))
        clock.tick(1000)
        await nextTick()
        assert.deepEqual(cards.map((piece) => piece.classList.contains('flip')), [false, false, false, true], 'the seconds card flips')
        assert.equal(foreign.classList.contains('flip'), false)
    } finally {
        app.unmount()
        el.remove()
    }
})

test('a valid deadline that arrives between the setup of the countdown and its mounted hook starts the countdown', async () => {
    // The countdown and the component that fills in the deadline come on the page by an update of
    // their parent. The new deadline then reaches the countdown in the same flush, before its
    // mounted hook, where a mount of the whole app would deliver it afterwards.
    const timers = clock.timers
    const el = document.body.appendChild(document.createElement('div'))
    const state = reactive({ shown: false, deadline: '' })
    const loader = { setup: () => { state.deadline = text(90); return () => h('i') } }
    const errors = []
    const events = []
    const app = createApp({ render: () => (state.shown ? [h(lib.Countdown, { deadline: state.deadline, onTimeElapsed: () => events.push(1) }), h(loader)] : h('p')) })
    app.config.errorHandler = (error) => errors.push(error.message)
    app.config.warnHandler = () => {}
    app.mount(el)
    const digits = () => [...el.querySelectorAll('.flip-card__top')].map((b) => b.textContent).join(':')
    try {
        state.shown = true
        await nextTick()
        assert.deepEqual(errors, ["Missing props 'deadline'"])
        assert.equal(digits(), '00:00:01:30')
        assert.equal(clock.timers, timers + 1, 'with one timer')

        clock.tick(2000)
        await nextTick()
        assert.equal(digits(), '00:00:01:28')

        clock.tick(88000)
        await nextTick()
        assert.equal(digits(), '00:00:00:00')
        assert.equal(events.length, 1, 'and timeElapsed at its end')
    } finally {
        app.unmount()
        el.remove()
    }
    assert.equal(clock.timers, timers)
})
