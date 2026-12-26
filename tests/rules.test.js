'use strict'

// The rules of the first tick, of deadline props that change together, of the timer, the card
// ids and the cards that come back at rest. Each test here fails on a one-line change of
// src/Countdown.vue that the other test files let through.
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { installDom } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')
const { createMounter } = require('./helpers/mount')
const { DAY, at, text, iso } = require('./helpers/deadline')

installDom()
const clock = installClock('2030-06-15T10:00:00.250')

const vue = require('vue')
const lib = require('../dist/vue3-flip-countdown.common.js')

const { createApp, h, nextTick, withDirectives } = vue
const { mount, unmountAll, seconds } = createMounter(vue, lib.Countdown, clock)

afterEach(unmountAll)

// Changes props as an app does: on its own, not in the same task as a tick of the clock.
async function set(view, props) {
    Object.assign(view.state, props)
    await nextTick()
}

// Puts the clock a quarter of a second into a second, whatever the tests before left behind.
// Nothing is mounted between two tests, so no timer runs on the way.
function settle() {
    clock.tick((1250 - (Date.now() % 1000)) % 1000)
}

// Moves the clock into the next second without reaching the first tick of a countdown that
// was mounted after settle(): 800 ms later it is x+1.050, the timer is due at x+1.250.
function intoTheNextSecond() {
    clock.tick(800)
}

// The name of an element: a card by its id without the random part, anything else by its class.
const named = (el) => el.id.replace(/-[0-9a-f-]{36}$/, '') || el.className

test('until the first tick a change shows at once, counted from the time the clock has by then', async () => {
    settle()
    const view = mount({ deadline: text(DAY) })
    await nextTick()
    intoTheNextSecond()

    await set(view, { deadline: text(90) })
    assert.equal(view.digits(), '00:00:01:30', 'not from the second the component was mounted in')
    assert.deepEqual(view.events, [])
})

test('until the first tick every change shows at once, also after the clock has moved on a second', async () => {
    settle()
    const view = mount({ deadline: text(DAY) })
    await nextTick()
    intoTheNextSecond()

    await set(view, { deadline: text(90) })
    assert.equal(view.digits(), '00:00:01:30')
    await set(view, { stop: true })
    assert.equal(view.digits(), '00:00:00:00', 'the second change')
    await set(view, { stop: false, countUp: true })
    assert.equal(view.digits(), '00:00:00:00')
    await set(view, { countUp: false })
    assert.equal(view.digits(), '00:00:01:30', 'the fourth')
    assert.deepEqual(view.events, [])
})

test('a change before the first tick is not a tick: the countdown it replaces cannot elapse', async () => {
    // 0.1.x compared one tick of its timer with the next. A deadline and a stop that arrive
    // before the first tick, in another second than the mount, left it without an event.
    settle()
    const view = mount({ deadline: text(DAY) })
    await nextTick()
    intoTheNextSecond()

    await set(view, { deadline: text(2 * DAY) })
    await set(view, { stop: true })
    assert.equal(view.digits(), '00:00:00:00')

    clock.tick(200)
    await nextTick()
    await seconds(3)
    assert.equal(view.digits(), '00:00:00:00')
    assert.deepEqual(view.events, [], 'no tick has seen time left')

    await set(view, { stop: false })
    await seconds(1)
    await set(view, { stop: true })
    await seconds(1)
    assert.deepEqual(view.events, [[]], 'a countdown that ran from one tick to the next does elapse')
})

test('of the deadline props that change together, deadlineISO wins over deadlineDate and deadline', async () => {
    const view = mount({ deadline: text(60), deadlineDate: at(2 * 60), deadlineISO: iso(3 * 60) })
    await seconds(1)

    await set(view, { deadlineDate: at(20 * 60), deadlineISO: iso(30 * 60) })
    await seconds(1)
    assert.equal(view.digits(), '00:00:29:59', 'deadlineISO and deadlineDate')

    await set(view, { deadline: text(40 * 60), deadlineDate: at(50 * 60), deadlineISO: iso(60 * 60) })
    await seconds(1)
    assert.equal(view.digits(), '00:00:59:59', 'all three')

    await set(view, { deadline: text(70 * 60), deadlineISO: iso(80 * 60) })
    await seconds(1)
    assert.equal(view.digits(), '00:01:19:59', 'deadlineISO and deadline')
    assert.deepEqual(view.errors, [])
    assert.deepEqual(view.events, [])
})

test('a new deadline keeps the one timer of the countdown', async () => {
    const timers = clock.timers
    const view = mount({ deadline: text(DAY) })
    assert.equal(clock.timers, timers + 1)

    await set(view, { deadline: text(2 * DAY) })
    assert.equal(clock.timers, timers + 1, 'before the first tick')

    await seconds(2)
    await set(view, { deadline: text(3 * DAY) })
    await set(view, { deadlineISO: iso(4 * DAY) })
    await set(view, { deadlineDate: at(5 * DAY) })
    await seconds(1)
    assert.equal(view.digits(), '04:23:59:59')
    assert.equal(clock.timers, timers + 1, 'after it')

    unmountAll()
    assert.equal(clock.timers, timers, 'which stops when the component is unmounted')
})

test('the ids are put on the cards, not on an element that a directive added to the root', async () => {
    const el = document.body.appendChild(document.createElement('div'))
    // What a tooltip or drag directive does: an element of its own in front of the cards.
    const marker = { beforeMount: (root) => root.insertBefore(document.createElement('i'), root.firstChild) }
    const ids = () => [...el.querySelector('.flip-clock').children].map((child) => `${child.tagName.toLowerCase()}:${named(child)}`)
    const cards = ['i:', 'span:flip-card-days', 'span:flip-card-hours', 'span:flip-card-minutes', 'span:flip-card-seconds']
    let seen
    const app = createApp({
        mounted() {
            seen = ids()
        },
        render: () => withDirectives(h(lib.Countdown, { deadline: text(DAY + 61) }), [[marker]]),
    })
    app.mount(el)
    try {
        assert.deepEqual(seen, cards, 'in the mounted hook of the parent')
        await nextTick()
        assert.deepEqual(ids(), cards, 'after the next render')

        const flipped = () => [...el.querySelectorAll('.flip-clock__piece')].map((piece) => piece.classList.contains('flip'))
        el.querySelectorAll('.flip-clock__piece').forEach((piece) => piece.classList.remove('flip'))
        await seconds(1)
        assert.deepEqual(flipped(), [false, false, false, true], 'and the card whose number changes is the one that flips')
    } finally {
        app.unmount()
        el.remove()
    }
})

test('a card that was shown again plays its flips from then on', async () => {
    const view = mount({ deadline: text(DAY) })
    await seconds(1)
    await set(view, { showSeconds: false })
    await set(view, { showSeconds: true })
    assert.deepEqual(view.still(), [false, false, false, true], 'its last flip is not played once more when it comes back')

    await seconds(2)
    assert.deepEqual(view.still(), [false, false, false, false])
    await set(view, { labels: { days: 'd', hours: 'h', minutes: 'm', seconds: 's' } })
    assert.deepEqual(view.still(), [false, false, false, false], 'later renders leave the cards alone')
})

test('cards that are made anew when flipAnimation is switched on come in at rest', async () => {
    // 0.1.x played the last flip of every card again at that moment.
    const view = mount({ deadline: text(DAY + 5), flipAnimation: false })
    await seconds(1)
    assert.deepEqual(view.pieces().map((piece) => piece.className), [
        'flip-clock__piece flip flip--still', 'flip-clock__piece', 'flip-clock__piece', 'flip-clock__piece flip',
    ])

    await set(view, { flipAnimation: true })
    assert.equal(view.el.querySelectorAll('.flip-card').length, 4)
    assert.deepEqual(view.still(), [true, false, false, true])

    await seconds(1)
    assert.deepEqual(view.still(), [true, false, false, false], 'and flip with the clock from then on')
    await set(view, { flipAnimation: false })
    assert.deepEqual(view.still(), [true, false, false, false], 'switching it off changes no class')
})

test('every card that has flipped comes in at rest when flipAnimation is switched on, not only the seconds', async () => {
    // One day left: the first tick moves all four cards.
    const view = mount({ deadline: text(DAY), flipAnimation: false })
    await seconds(1)
    assert.equal(view.digits(), '00:23:59:59')
    assert.deepEqual(view.pieces().map((piece) => piece.className), Array(4).fill('flip-clock__piece flip'))

    await set(view, { flipAnimation: true })
    assert.deepEqual(view.flipped(), [true, true, true, true])
    assert.deepEqual(view.still(), [true, true, true, true])

    await seconds(1)
    assert.deepEqual(view.still(), [true, true, true, false], 'the next tick flips the card whose number changes, and only that one')
})

test('a card that never moved gets no class when it is shown again or comes back', async () => {
    // 0.1.x gave `flip` to the cards whose number had changed, and to no others.
    const view = mount({ deadline: text(90) })
    await seconds(1)
    await set(view, { showDays: false })
    await set(view, { showDays: true })
    assert.deepEqual(view.pieces().map((piece) => piece.className), [
        'flip-clock__piece', 'flip-clock__piece', 'flip-clock__piece flip flip--still', 'flip-clock__piece flip',
    ])
})

test('deadlineISO and deadlineDate may be null or empty when it is mounted, as in 0.1.x', async () => {
    const views = [
        mount({ deadline: text(90), deadlineDate: null }),
        mount({ deadline: text(90), deadlineISO: null }),
        mount({ deadline: text(90), deadlineISO: '', deadlineDate: null }),
        mount({ deadlineDate: null, deadlineISO: iso(90) }),
    ]
    await nextTick()
    views.forEach((view, i) => {
        assert.deepEqual(view.errors, [], `view ${i}`)
        assert.equal(view.digits(), '00:00:01:30', `view ${i}`)
    })
})
