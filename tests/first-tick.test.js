'use strict'

// The first tick of the timer. 0.1.x compared what one tick saw with what the next one saw, and
// its first tick always counted, because only the timer moved its clock. The cards are brought
// up to date before that tick, when the component is mounted and when a prop changes, and that
// must not take the tick away: not when the clock has reached its next second by then.
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { installDom } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')
const { createMounter } = require('./helpers/mount')
const { DAY, at, text } = require('./helpers/deadline')

installDom()
const clock = installClock('2030-06-15T10:00:00.250')

const vue = require('vue')
const lib = require('../dist/vue3-flip-countdown.common.js')

const { createApp, h, nextTick } = vue
const { mount, unmountAll, seconds } = createMounter(vue, lib.Countdown, clock)

afterEach(unmountAll)

async function set(view, props) {
    Object.assign(view.state, props)
    await nextTick()
}

// A quarter of a second into a second, whatever the tests before left behind.
function settle() {
    clock.tick((1250 - (Date.now() % 1000)) % 1000)
}

test('a deadline that arrives before the first tick, in the next second of the clock, elapses as in 0.1.x', async () => {
    settle()
    const view = mount({ deadline: text(DAY) })
    await nextTick()

    // x+1.050: the first tick is due at x+1.250
    clock.tick(800)
    await set(view, { deadline: text(1) })
    assert.equal(view.digits(), '00:00:00:01')

    // the first tick sees one second left, as the first tick of 0.1.x did
    clock.tick(200)
    await nextTick()
    assert.deepEqual(view.events, [])

    // the second tick sees none
    await seconds(1)
    assert.equal(view.digits(), '00:00:00:00')
    assert.deepEqual(view.events, [[]])
})

test('after the first tick, stop waits for the next tick and elapses the countdown, also when the deadline came late in the first second', async () => {
    settle()
    const view = mount({ deadline: text(DAY) })
    await nextTick()

    clock.tick(800)
    await set(view, { deadline: text(2 * DAY) })
    assert.equal(view.digits(), '02:00:00:00')

    // the first tick
    clock.tick(200)
    await nextTick()

    clock.tick(300)
    await set(view, { stop: true })
    assert.equal(view.digits(), '02:00:00:00', 'the first tick is over: the cards move with the clock')

    clock.tick(700)
    await nextTick()
    assert.equal(view.digits(), '00:00:00:00')
    assert.deepEqual(view.events, [[]], 'as in 0.1.x')
})

test('a mount that takes until the next second of the clock keeps its first tick', async () => {
    // The timer starts before the component is mounted. A page that takes a while to render
    // the rest reaches the next second in between.
    settle()
    const el = document.body.appendChild(document.createElement('div'))
    let events = 0
    const slow = { beforeMount: () => clock.tick(800), render: () => h('p') }
    const app = createApp({ render: () => [h(lib.Countdown, { deadline: text(2), onTimeElapsed: () => events++ }), h(slow)] })
    app.mount(el)
    const digits = () => [...el.querySelectorAll('.flip-card__top')].map((b) => b.textContent).join(':')
    try {
        await nextTick()
        assert.equal(digits(), '00:00:00:01', 'the time left by the clock, which has moved on')

        // the first tick, 200 ms later, still sees that second
        clock.tick(200)
        await nextTick()
        assert.equal(digits(), '00:00:00:01')
        assert.equal(events, 0)

        clock.tick(1000)
        await nextTick()
        assert.equal(digits(), '00:00:00:00')
        assert.equal(events, 1, 'as in 0.1.x')
    } finally {
        app.unmount()
        el.remove()
    }
})

test('a parent that renders again with a new Date for the same moment takes no tick away either', async () => {
    settle()
    const view = mount({ deadlineDate: at(2) })
    await nextTick()

    clock.tick(800)
    await set(view, { deadlineDate: new Date(view.state.deadlineDate.getTime()) })
    clock.tick(200)
    await nextTick()
    assert.equal(view.digits(), '00:00:00:01')

    await seconds(1)
    assert.equal(view.digits(), '00:00:00:00')
    assert.deepEqual(view.events, [[]])
})
