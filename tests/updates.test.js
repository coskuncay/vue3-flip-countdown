'use strict'

// Props and exposed values that change in ways 0.1.x let pass. Apps written for it must not
// start to fail: after it was mounted, 0.1.x only ever looked at `deadline`.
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

const { createApp, h, nextTick, reactive, withDirectives } = vue
const { mount, unmountAll, seconds } = createMounter(vue, lib.Countdown, clock)

afterEach(unmountAll)

async function set(view, props) {
    Object.assign(view.state, props)
    await nextTick()
}

test('a deadlineISO or deadlineDate that cannot be read after it was mounted is passed over', async () => {
    // What a page does while it loads its data again: `new Date(order.expiresAt)` with nothing in `order`.
    const unreadable = [['deadlineDate', new Date(undefined)], ['deadlineDate', new Date(null)], ['deadlineISO', 'Invalid date'], ['deadlineISO', 'abc']]
    for (const [prop, value] of unreadable) {
        const view = mount({ [prop]: prop === 'deadlineISO' ? iso(DAY) : at(DAY) })
        await seconds(1)
        const good = view.state[prop]

        await set(view, { [prop]: value })
        await seconds(1)
        assert.deepEqual(view.errors, [], `${prop} = ${value}: no error`)
        assert.equal(view.digits(), '00:23:59:58', `${prop} = ${value}: the countdown keeps its deadline`)

        await set(view, { [prop]: good })
        await set(view, { [prop]: prop === 'deadlineISO' ? iso(2 * DAY) : at(2 * DAY) })
        await seconds(1)
        assert.equal(view.digits(), '01:23:59:59', `${prop}: and follows the next one that can be read`)
        assert.deepEqual(view.events, [])
        view.unmount()
    }
})

test('on a development build of Vue such a value does not stop the page from updating', async () => {
    // No error handler here: an error thrown while the parent renders would end its update.
    const el = document.body.appendChild(document.createElement('div'))
    const state = reactive({ order: { expiresAt: at(DAY).getTime() }, status: 'ok' })
    const app = createApp({ render: () => [h(lib.Countdown, { deadlineDate: new Date(state.order.expiresAt) }), h('p', state.status)] })
    app.config.warnHandler = () => {}
    app.mount(el)
    try {
        clock.tick(1000)
        await nextTick()
        Object.assign(state, { order: {}, status: 'loading' })
        await nextTick()
        assert.equal(el.querySelector('p').textContent, 'loading')

        Object.assign(state, { order: { expiresAt: at(DAY).getTime() }, status: 'loaded' })
        await nextTick()
        assert.equal(el.querySelector('p').textContent, 'loaded')
        clock.tick(1000)
        await nextTick()
        assert.equal([...el.querySelectorAll('.flip-card__top')].map((b) => b.textContent).join(':'), '00:23:59:59')
    } finally {
        app.unmount()
        el.remove()
    }
})

test('an unreadable deadlineISO lets a deadlineDate or deadline that changed with it through', async () => {
    const view = mount({ deadlineISO: iso(DAY) })
    await seconds(1)

    await set(view, { deadlineISO: 'abc', deadlineDate: at(2 * DAY) })
    await seconds(1)
    assert.equal(view.digits(), '01:23:59:59')

    await set(view, { deadlineISO: 'abcd', deadlineDate: new Date(NaN), deadline: text(3 * DAY) })
    await seconds(1)
    assert.equal(view.digits(), '02:23:59:59')
    assert.deepEqual(view.errors, [])
})

test('a new Date object for the same moment does not take over from deadlineISO', async () => {
    // `:deadlineDate="new Date(x)"` in a template is a new object at every render of the parent.
    const view = mount({ deadlineISO: iso(2 * DAY), deadlineDate: at(600) })
    await seconds(1)
    assert.equal(view.digits(), '01:23:59:59')

    await set(view, { deadlineDate: new Date(view.state.deadlineDate.getTime()), labels: { days: 'd', hours: 'h', minutes: 'm', seconds: 's' } })
    await seconds(1)
    assert.equal(view.digits(), '01:23:59:58', 'as in 0.1.x')

    await set(view, { deadlineDate: at(1200) })
    await seconds(1)
    assert.equal(view.digits(), '00:00:19:59', 'a Date for another moment is a new deadline')
})

test('a valid deadline that arrives while the component is being mounted starts the countdown', async () => {
    // The deadline is empty when the countdown is set up, and a component after it fills it in.
    const timers = clock.timers
    const el = document.body.appendChild(document.createElement('div'))
    const state = reactive({ deadline: '' })
    const loader = { setup: () => { state.deadline = text(90); return () => h('i') } }
    const errors = []
    const app = createApp({ render: () => [h(lib.Countdown, { deadline: state.deadline }), h(loader)] })
    app.config.errorHandler = (error) => errors.push(error.message)
    app.config.warnHandler = () => {}
    app.mount(el)
    const digits = () => [...el.querySelectorAll('.flip-card__top')].map((b) => b.textContent).join(':')
    try {
        await nextTick()
        assert.deepEqual(errors, ["Missing props 'deadline'"])
        assert.equal(digits(), '00:00:01:30')
        assert.equal(clock.timers, timers + 1, 'with a timer')

        clock.tick(2000)
        await nextTick()
        assert.equal(digits(), '00:00:01:28')
    } finally {
        app.unmount()
        el.remove()
    }
    assert.equal(clock.timers, timers)
})

test('moving the exposed clock from outside is a tick, as in 0.1.x', async () => {
    // What a test of an app does to let time pass, or an app that drives the countdown itself.
    const view = mount({ deadline: text(90) })
    await seconds(1)
    const { countdown } = view

    countdown.now += 10
    await nextTick()
    assert.equal(view.digits(), '00:00:01:19')
    assert.deepEqual(view.events, [])

    countdown.now = countdown.date
    await nextTick()
    assert.equal(view.digits(), '00:00:00:00')
    assert.deepEqual(view.events, [[]])
})

test('the exposed clock is left to the timer until its first tick, as in 0.1.x', async () => {
    const before = Math.trunc(Date.now() / 1000)
    const view = mount({ deadline: text(90) })
    clock.tick(900)
    await set(view, { deadline: text(DAY) })
    assert.equal(view.countdown.now, before, 'bringing the cards up to date does not move it')
    assert.equal(view.countdown.diff, DAY, 'the cards go by the time it really is')

    clock.tick(100)
    await nextTick()
    assert.equal(view.countdown.now, before + 1)
})

test('without a deadline to count to, the cards show zeros', async () => {
    const view = mount({ deadline: text(90) })
    await seconds(1)

    // 0.1.x computed with it and ended the countdown.
    view.countdown.date = null
    await seconds(1)
    assert.equal(view.digits(), '00:00:00:00')
    assert.deepEqual(view.events, [[]])

    const up = mount({ deadline: 'not a date', countUp: true })
    await seconds(2)
    assert.equal(up.digits(), '00:00:00:00', 'also when counting up')
})

test('the ids are in the first render, as in 0.1.x: for a directive on the component and right after mount()', () => {
    const el = document.body.appendChild(document.createElement('div'))
    const ids = (root) => [...root.querySelectorAll('.flip-clock__piece')].map((piece) => piece.id.replace(/-[0-9a-f-]{36}$/, ''))
    const expected = ['flip-card-days', 'flip-card-hours', 'flip-card-minutes', 'flip-card-seconds']
    let seen
    const directive = { mounted: (root) => { seen = ids(root) } }
    const app = createApp({ render: () => withDirectives(h(lib.Countdown, { deadline: text(DAY) }), [[directive]]) })
    app.mount(el)
    try {
        assert.deepEqual(seen, expected, 'in the mounted hook of a directive, which runs before the one of the component')
        assert.deepEqual(ids(el), expected)
    } finally {
        app.unmount()
        el.remove()
    }
})
