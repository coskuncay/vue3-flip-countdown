'use strict'

// The component in a browser page (jsdom), with a clock the tests control.
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { installDom, html } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')

installDom()
const clock = installClock('2030-06-15T10:00:00.250')

const { createApp, h, KeepAlive, nextTick, reactive, resolveComponent } = require('vue')
const lib = require('../dist/vue3-flip-countdown.common.js')

const DAY = 24 * 60 * 60

// A deadline some seconds away from now, in each of the three forms the component accepts.
const at = (seconds) => new Date(Math.trunc(Date.now() / 1000) * 1000 + seconds * 1000)
const pad = (value) => String(value).padStart(2, '0')
const text = (seconds) => {
    const d = at(seconds)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
const iso = (seconds) => at(seconds).toISOString()

const mounted = []

function mount(props = {}) {
    const el = document.body.appendChild(document.createElement('div'))
    const state = reactive({ ...props })
    const view = { el, state, events: 0, errors: [], warnings: [] }
    const app = createApp({
        render: () => h(lib.Countdown, { ...state, ref: 'countdown', onTimeElapsed: () => view.events++ }),
    })
    app.config.errorHandler = (error) => view.errors.push(error.message)
    app.config.warnHandler = (message) => view.warnings.push(message)
    const root = app.mount(el)
    view.countdown = root.$refs.countdown
    view.digits = () => [...el.querySelectorAll('.flip-clock__piece')].map((piece) => piece.querySelector('b, .no-animation__card').textContent).join(':')
    view.back = () => [...el.querySelectorAll('.flip-clock__piece')].map((piece) => piece.querySelector('b:nth-of-type(3)').getAttribute('data-value')).join(':')
    view.flipped = () => [...el.querySelectorAll('.flip-clock__piece')].map((piece) => piece.classList.contains('flip'))
    view.unmount = () => {
        app.unmount()
        el.remove()
    }
    mounted.push(view)
    return view
}

// Changes props as an app does: on its own, not in the same task as a tick of the clock.
async function set(view, props) {
    Object.assign(view.state, props)
    await nextTick()
}

// Lets a second pass and Vue render the result.
async function seconds(count) {
    for (let i = 0; i < count; i++) {
        clock.tick(1000)
        await nextTick()
    }
}

afterEach(() => {
    mounted.splice(0).forEach((view) => view.unmount())
})

test('renders the markup of 0.1.x', async () => {
    const view = mount({ deadline: text(DAY + 2 * 3600 + 3 * 60 + 4) })
    await nextTick()

    const card = (unit, value, label) =>
        `<span class="flip-clock__piece flip" data-v-3d37764e="" id="flip-card-${unit}-ID"><div data-v-3d37764e="">` +
        '<span class="flip-clock__card flip-card" data-v-3d37764e="">' +
        `<b class="flip-card__top" data-v-3d37764e="">${value}</b>` +
        `<b class="flip-card__bottom" data-v-3d37764e="" data-value="${value}"></b>` +
        '<b class="flip-card__back" data-v-3d37764e="" data-value="00"></b>' +
        '<b class="flip-card__back-bottom" data-v-3d37764e="" data-value="00"></b>' +
        `</span></div><span class="flip-clock__slot" data-v-3d37764e="">${label}</span></span>`

    assert.equal(
        html(view.el),
        '<div class="flip-clock" data-v-3d37764e="" style="--74563187: #EC685C; --67c89d8f: #EC685C; --2d4d4d0a: #222222; --03f557d4: #222222; --26359bf9: #393939;">' +
            card('days', '01', 'Days') + card('hours', '02', 'Hours') + card('minutes', '03', 'Minutes') + card('seconds', '04', 'Seconds') +
            '</div>'
    )
    assert.deepEqual(view.warnings, [])
})

test('adds its stylesheet to the page once', () => {
    mount()
    mount()
    const styles = document.head.querySelectorAll('style[data-vue3-flip-countdown]')
    assert.equal(styles.length, 1)
    assert.equal(styles[0].type, 'text/css')
    assert.ok(styles[0].textContent.includes('.flip-clock[data-v-3d37764e]'))
})

test('counts down to 32 days and 10 seconds after the page loaded when no deadline is given', async () => {
    const view = mount()
    await nextTick()
    assert.equal(view.digits(), '32:00:00:10')
})

test('shows the time left as soon as it is mounted (#8)', async () => {
    const view = mount({ deadline: text(DAY + 2 * 3600 + 3 * 60 + 4) })
    assert.equal(view.digits(), '00:00:00:00', 'the first render is the placeholder 0.1.x rendered')

    await nextTick()
    assert.equal(view.digits(), '01:02:03:04')

    await seconds(1)
    assert.equal(view.digits(), '01:02:03:03')
    assert.equal(view.back(), '00:00:00:04', 'the card flips from the previous value')
})

test('does not play a flip from the placeholder when it is mounted', async () => {
    const finished = []
    const asked = []
    Element.prototype.getAnimations = function (options) {
        asked.push([this, options])
        return ['flipTop-3d37764e', 'flipBottom-3d37764e'].map((animationName) => ({ animationName, finish: () => finished.push(animationName) }))
    }
    try {
        const view = mount({ deadline: text(DAY) })
        assert.deepEqual(asked, [[view.el.querySelector('.flip-clock'), { subtree: true }]])
        assert.deepEqual(finished, ['flipTop-3d37764e', 'flipBottom-3d37764e'])
        await seconds(2)
        assert.equal(finished.length, 2, 'later flips are played')
    } finally {
        delete Element.prototype.getAnimations
    }
})

test('leaves the animations that the page runs on the component alone', async () => {
    const finished = []
    const animation = (animationName, finish) => ({ animationName, finish: finish || (() => finished.push(animationName)) })
    const endless = () => {
        throw new Error('an endless animation cannot be finished')
    }
    Element.prototype.getAnimations = () => [
        animation('fadeIn'),
        animation('pulse', endless),
        animation(undefined, endless),
        animation('flipTop-3d37764e'),
        animation('flipBottom-3d37764e'),
    ]
    try {
        const view = mount({ deadline: text(DAY) })
        assert.deepEqual(finished, ['flipTop-3d37764e', 'flipBottom-3d37764e'])
        assert.deepEqual(view.errors, [])
    } finally {
        delete Element.prototype.getAnimations
    }
})

test('accepts the deadline as a string, an ISO string or a Date', async () => {
    const views = [mount({ deadline: text(90) }), mount({ deadlineISO: iso(90) }), mount({ deadlineDate: at(90) })]
    await nextTick()
    views.forEach((view) => assert.equal(view.digits(), '00:00:01:30'))
})

test('emits timeElapsed once, when the countdown reaches zero', async () => {
    const view = mount({ deadline: text(3) })
    await seconds(2)
    assert.equal(view.digits(), '00:00:00:01')
    assert.equal(view.events, 0)

    await seconds(1)
    assert.equal(view.digits(), '00:00:00:00')
    assert.equal(view.back(), '00:00:00:01')
    assert.equal(view.events, 1)

    await seconds(5)
    assert.equal(view.events, 1)
})

test('does not emit timeElapsed for a deadline that had already passed when it was mounted (#10)', async () => {
    const views = [mount({ deadline: text(-3600) }), mount({ deadlineISO: iso(-3600) }), mount({ deadlineDate: at(-3600) })]
    await seconds(5)
    views.forEach((view) => {
        assert.equal(view.digits(), '00:00:00:00')
        assert.equal(view.events, 0)
    })
})

test('stop shows zeros from the next tick on and emits timeElapsed, like 0.1.x', async () => {
    const view = mount({ deadline: text(DAY) })
    await seconds(1)

    await set(view, { stop: true })
    assert.equal(view.digits(), '00:23:59:59')

    await seconds(1)
    assert.equal(view.digits(), '00:00:00:00')
    assert.equal(view.events, 1)

    await seconds(3)
    assert.equal(view.events, 1)

    await set(view, { stop: false })
    assert.equal(view.digits(), '00:00:00:00')

    await seconds(1)
    assert.equal(view.digits(), '00:23:59:54')
    assert.equal(view.events, 1)
})

test('what happens before the first tick does not emit timeElapsed, as in 0.1.x', async () => {
    // 0.1.x showed 00 until the first tick and compared one tick with the next, so nothing
    // could end before a tick had seen time left.
    const stopped = mount({ deadline: text(DAY) })
    await set(stopped, { stop: true })
    assert.equal(stopped.digits(), '00:00:00:00', 'until the first tick, a change shows at once')

    const expired = mount()
    await set(expired, { deadlineISO: iso(-60) })
    assert.equal(expired.digits(), '00:00:00:00')

    const short = mount({ deadline: text(1) })
    await nextTick()
    assert.equal(short.digits(), '00:00:00:01')

    await seconds(5)
    for (const view of [stopped, expired, short]) {
        assert.equal(view.digits(), '00:00:00:00')
        assert.equal(view.events, 0)
    }

    await set(stopped, { stop: false })
    await seconds(1)
    assert.equal(stopped.digits(), '00:23:59:54')
    await set(expired, { deadlineISO: iso(2) })
    await seconds(2)
    assert.deepEqual([stopped.events, expired.events], [0, 1], 'a countdown that runs after that emits when it ends')
})

test('until the first tick, the cards show a change at once and without a flip', async () => {
    const finished = []
    Element.prototype.getAnimations = () => [{ animationName: 'flipTop-3d37764e', finish: () => finished.push(1) }]
    try {
        // A deadline that the parent sets in its mounted hook: the default never gets on screen.
        const el = document.body.appendChild(document.createElement('div'))
        const app = createApp({
            data: () => ({ deadline: undefined, stop: true }),
            mounted() {
                this.deadline = text(90)
                this.stop = false
            },
            render() {
                return h(lib.Countdown, { deadline: this.deadline, stop: this.stop })
            },
        })
        app.mount(el)
        const digits = () => [...el.querySelectorAll('.flip-card__top')].map((b) => b.textContent).join(':')
        await nextTick()
        assert.equal(digits(), '00:00:01:30')
        const skipped = finished.length
        assert.ok(skipped > 1, 'when it was mounted, and for the changes')

        clock.tick(1000)
        await nextTick()
        assert.equal(digits(), '00:00:01:29')
        assert.equal(finished.length, skipped, 'flips are played from the first tick on')
        app.unmount()
        el.remove()
    } finally {
        delete Element.prototype.getAnimations
    }
})

test('a countdown that is stopped from the start emits nothing', async () => {
    const view = mount({ deadline: text(DAY), stop: true })
    await seconds(3)
    assert.equal(view.digits(), '00:00:00:00')
    assert.equal(view.events, 0)
})

test('follows a deadline that changes after it was mounted (#4)', async () => {
    for (const [prop, value] of [['deadline', text], ['deadlineISO', iso], ['deadlineDate', at]]) {
        const view = mount({ [prop]: value(DAY) })
        await seconds(2)
        assert.equal(view.digits(), '00:23:59:58', prop)

        await set(view, { [prop]: value(5 * DAY + 6 * 3600) })
        assert.equal(view.digits(), '00:23:59:58', `${prop}: the cards move with the clock, like a new deadline in 0.1.x`)

        await seconds(1)
        assert.equal(view.digits(), '05:05:59:59', prop)
        assert.equal(view.back(), '00:23:00:58', `${prop}: the cards that change flip from the old time to the new one`)

        await seconds(1)
        assert.equal(view.digits(), '05:05:59:58', prop)
        assert.equal(view.events, 0, prop)
    }
})

test('emits timeElapsed when the deadline is moved into the past, and counts again when it is moved back', async () => {
    const view = mount({ deadline: text(DAY) })
    await seconds(1)

    await set(view, { deadline: text(-60) })
    assert.equal(view.events, 0)
    await seconds(1)
    assert.equal(view.digits(), '00:00:00:00')
    assert.equal(view.events, 1, 'at the next tick, as in 0.1.x')

    await set(view, { deadline: text(-120) })
    await seconds(2)
    assert.equal(view.events, 1)

    await set(view, { deadline: text(3) })
    await seconds(1)
    assert.equal(view.digits(), '00:00:00:02')
    await seconds(2)
    assert.equal(view.digits(), '00:00:00:00')
    assert.equal(view.events, 2)
})

test('deadlineISO wins over deadlineDate, which wins over deadline', async () => {
    const view = mount({ deadline: text(60), deadlineDate: at(2 * 60), deadlineISO: iso(3 * 60) })
    await nextTick()
    assert.equal(view.digits(), '00:00:03:00')
    assert.equal(mount({ deadline: text(60), deadlineDate: at(2 * 60) }).countdown.diff, 2 * 60)
})

test('after it was mounted, the countdown follows the deadline prop that changes', async () => {
    const view = mount({ deadline: text(60), deadlineDate: at(2 * 60), deadlineISO: iso(3 * 60) })
    await nextTick()

    await set(view, { deadline: text(10 * 60) })
    await seconds(1)
    assert.equal(view.digits(), '00:00:09:59', 'a new deadline is followed whatever else is set, as in 0.1.x')

    await set(view, { deadlineDate: at(20 * 60) })
    await seconds(1)
    assert.equal(view.digits(), '00:00:19:59')

    await set(view, { deadlineISO: iso(30 * 60) })
    await seconds(1)
    assert.equal(view.digits(), '00:00:29:59')

    await set(view, { deadline: text(40 * 60), deadlineDate: at(50 * 60) })
    await seconds(1)
    assert.equal(view.digits(), '00:00:49:59', 'of two that change together, the one that wins at mount')
    assert.deepEqual(view.errors, [])
})

test('a deadline prop that is emptied is not a new deadline', async () => {
    for (const [prop, value] of [['deadlineISO', iso], ['deadlineDate', at]]) {
        const view = mount({ [prop]: value(2) })
        await seconds(2)
        assert.equal(view.events, 1, prop)

        // What an app does that loads the deadline again when the countdown has ended.
        for (const empty of [undefined, null, prop === 'deadlineISO' ? '' : undefined]) {
            const restored = view.state[prop]
            await set(view, { [prop]: empty })
            await seconds(1)
            assert.equal(view.digits(), '00:00:00:00', `${prop}: does not fall back to the default deadline`)
            await set(view, { [prop]: restored })
            await seconds(1)
        }
        assert.equal(view.events, 1, `${prop}: the same deadline does not elapse again`)
        assert.deepEqual(view.errors, [])

        await set(view, { [prop]: value(DAY) })
        await seconds(1)
        assert.equal(view.digits(), '00:23:59:59', prop)
    }
})

test('a new Date object for the same moment changes nothing', async () => {
    const view = mount({ deadlineDate: at(2) })
    await seconds(1)
    for (let i = 0; i < 5; i++) {
        await set(view, { deadlineDate: new Date(view.state.deadlineDate.getTime()) })
        await seconds(1)
    }
    assert.equal(view.digits(), '00:00:00:00')
    assert.equal(view.events, 1)
})

test('reports an invalid deadline with the errors of 0.1.x', async () => {
    const view = mount({ deadline: 'not a date' })
    await seconds(2)
    assert.deepEqual(view.errors, ["Invalid props value, correct the 'deadline'"])
    assert.equal(view.digits(), '00:00:00:00')

    await set(view, { deadline: text(90) })
    await seconds(1)
    assert.equal(view.digits(), '00:00:01:29', 'starts counting once the deadline is valid')

    await set(view, { deadline: 'still not a date' })
    await seconds(1)
    assert.deepEqual(view.errors.slice(1), ["Invalid props value, correct the 'deadline'"])
    assert.equal(view.digits(), '00:00:01:28', 'keeps counting to the last valid deadline')

    await set(view, { deadlineISO: 'not a date either' })
    await seconds(1)
    assert.equal(view.errors.length, 3)
    assert.equal(view.digits(), '00:00:01:27')

    assert.deepEqual(mount({ deadline: '' }).errors, ["Missing props 'deadline'"])
    assert.deepEqual(mount({ deadlineISO: 'nonsense' }).errors, ["Invalid props value, correct the 'deadline'"])
})

test('an invalid deadline leaves the component as 0.1.x left it', async () => {
    const timers = clock.timers
    const view = mount({ deadline: 'not a date' })
    assert.equal(clock.timers, timers, 'no timer runs')
    assert.equal(view.countdown.interval, null)
    assert.ok(Number.isNaN(view.countdown.date))

    // the errors of a deadline that becomes invalid later
    const valid = mount({ deadline: text(90) })
    await seconds(1)
    await set(valid, { deadline: '' })
    await set(valid, { deadline: null })
    assert.equal(valid.errors[0], "Invalid props value, correct the 'deadline'")
    assert.match(valid.errors[1], /replace/)
    await seconds(1)
    assert.equal(valid.digits(), '00:00:01:28')
})

test('a mount that fails leaves no timer behind', () => {
    // Without an error handler, the development build of Vue throws the error of a hook out of mount().
    const timers = clock.timers
    const el = document.createElement('div')
    const app = createApp({ render: () => h(lib.Countdown, { deadline: 'not a date' }) })
    app.config.warnHandler = () => {}
    const error = console.error
    console.error = () => {}
    try {
        app.mount(el)
    } catch (e) {
        assert.equal(e.message, "Invalid props value, correct the 'deadline'")
    } finally {
        console.error = error
    }
    if (el.querySelector('.flip-clock')) {
        // a production build of Vue logs the error and mounts the component
        app.unmount()
    }
    assert.equal(clock.timers, timers)
})

test('countUp shows the time elapsed since the deadline (#1)', async () => {
    const view = mount({ deadline: text(-(DAY + 90)), countUp: true })
    await nextTick()
    assert.equal(view.digits(), '01:00:01:30')

    await seconds(2)
    assert.equal(view.digits(), '01:00:01:32')
    assert.equal(view.back(), '00:00:00:31')
    assert.equal(view.events, 0)
})

test('countUp shows zeros until the deadline, then starts counting', async () => {
    const view = mount({ deadline: text(2), countUp: true })
    await seconds(2)
    assert.equal(view.digits(), '00:00:00:00')
    await seconds(3)
    assert.equal(view.digits(), '00:00:00:03')
    assert.equal(view.events, 0)
})

test('countUp can be switched on when a countdown ends', async () => {
    const view = mount({ deadline: text(2) })
    await seconds(2)
    assert.equal(view.events, 1)

    await set(view, { countUp: true })
    assert.equal(view.digits(), '00:00:00:00')
    await seconds(3)
    assert.equal(view.digits(), '00:00:00:03')

    await set(view, { countUp: false })
    assert.equal(view.digits(), '00:00:00:03')
    await seconds(1)
    assert.equal(view.digits(), '00:00:00:00')
    assert.equal(view.events, 1)

    await set(view, { deadline: text(2) })
    await seconds(2)
    assert.equal(view.events, 2, 'a countdown again, it emits when it ends')
})

test('labels and the show props can change after it was mounted', async () => {
    const view = mount({ deadline: text(DAY) })
    await nextTick()
    const labels = () => [...view.el.querySelectorAll('.flip-clock__slot')].map((label) => label.textContent)
    const hidden = () => [...view.el.querySelectorAll('.flip-clock__piece')].map((piece) => piece.style.display === 'none')
    assert.deepEqual(labels(), ['Days', 'Hours', 'Minutes', 'Seconds'])
    assert.deepEqual(hidden(), [false, false, false, false])

    view.state.labels = { days: 'Gün', hours: 'Saat', minutes: 'Dakika', seconds: 'Saniye' }
    view.state.showDays = false
    view.state.showSeconds = false
    await nextTick()
    assert.deepEqual(labels(), ['Gün', 'Saat', 'Dakika', 'Saniye'])
    assert.deepEqual(hidden(), [true, false, false, true])
    assert.deepEqual(view.warnings, [])
})

test('labels may repeat', async () => {
    const view = mount({ deadline: text(DAY), labels: { days: '', hours: '', minutes: '', seconds: '' } })
    await seconds(2)
    assert.equal(view.digits(), '00:23:59:58')
    assert.deepEqual(view.warnings, [])
})

test('the days card switches to its wide classes for four digits', async () => {
    const classes = (view) => [...view.el.querySelectorAll('.flip-clock__piece')].map((piece) => [...piece.querySelectorAll('b')].map((b) => b.className).join(' '))
    const narrow = 'flip-card__top flip-card__bottom flip-card__back flip-card__back-bottom'
    const wide = 'flip-card__top-4digits flip-card__bottom-4digits flip-card__back-4digits flip-card__back-bottom-4digits'

    const view = mount({ deadline: text(1500 * DAY) })
    await nextTick()
    assert.equal(view.digits(), '1500:00:00:00')
    assert.deepEqual(classes(view), [wide, narrow, narrow, narrow])

    await set(view, { deadline: text(999 * DAY) })
    await seconds(1)
    assert.equal(view.digits(), '998:23:59:59')
    assert.deepEqual(classes(view), [narrow, narrow, narrow, narrow])
})

test('renders plain numbers without the flip animation', async () => {
    const view = mount({ deadline: text(90), flipAnimation: false, showLabels: false })
    await nextTick()
    assert.equal(view.el.querySelectorAll('b').length, 0)
    assert.equal(view.el.querySelectorAll('.flip-clock__slot').length, 0)
    assert.equal(view.digits(), '00:00:01:30')
})

test('passes the colors and sizes to the stylesheet', async () => {
    const view = mount({ mainColor: 'red', mainFlipBackgroundColor: '#a70000', secondFlipBackgroundColor: '#000', labelColor: 'blue', countdownSize: '1.5rem', labelSize: '0.8rem' })
    await nextTick()
    const root = view.el.querySelector('.flip-clock')
    const value = (name) => root.style.getPropertyValue(name)
    assert.deepEqual(['--67c89d8f', '--74563187', '--03f557d4', '--26359bf9', '--2d4d4d0a'].map(value), ['red', 'red', '#a70000', '#000', 'blue'])
    assert.equal(view.el.querySelector('.flip-card').style.fontSize, '1.5rem')
    assert.equal(view.el.querySelector('.flip-clock__slot').style.fontSize, '0.8rem')

    view.state.secondFlipColor = 'orange'
    await nextTick()
    assert.equal(value('--74563187'), 'orange')
})

test('a vnode that is mounted a second time is not taken for server-rendered markup', async () => {
    let skipped = 0
    Element.prototype.getAnimations = () => {
        skipped++
        return []
    }
    try {
        const el = document.body.appendChild(document.createElement('div'))
        const state = reactive({ on: true })
        const vnode = h(lib.Countdown, { deadline: text(90) })
        const app = createApp({ render: () => (state.on ? vnode : null) })
        app.config.warnHandler = () => {}
        app.mount(el)
        assert.equal(skipped, 1)
        state.on = false
        await nextTick()
        state.on = true
        await nextTick()
        assert.equal(el.querySelectorAll('.flip-clock__piece').length, 4)
        assert.equal(skipped, 2, 'no flip from 00 is played')
        app.unmount()
        el.remove()
    } finally {
        delete Element.prototype.getAnimations
    }
})

test('a card that is shown again does not replay its last flip, nor does a component that <KeepAlive> brings back', async () => {
    const asked = []
    Element.prototype.getAnimations = function () {
        asked.push(this.id.replace(/-[0-9a-f-]{36}$/, '') || this.className)
        return []
    }
    try {
        const view = mount({ deadline: text(DAY) })
        await seconds(1)
        asked.length = 0
        await set(view, { showDays: false, showSeconds: false })
        assert.deepEqual(asked, [])
        await set(view, { showDays: true })
        assert.deepEqual(asked, ['flip-card-days'])

        const el = document.body.appendChild(document.createElement('div'))
        const state = reactive({ on: true })
        const app = createApp({ render: () => h(KeepAlive, null, { default: () => (state.on ? h(lib.Countdown, { deadline: text(DAY) }) : null) }) })
        app.mount(el)
        await nextTick()
        state.on = false
        await nextTick()
        asked.length = 0
        state.on = true
        await nextTick()
        assert.deepEqual(asked, ['flip-clock'])
        app.unmount()
        el.remove()
    } finally {
        delete Element.prototype.getAnimations
    }
})

test('where another copy of Vue renders it, the app still mounts, as with 0.1.x', () => {
    // The component then does nothing, because its hooks belong to the Vue it imports. A template
    // ref on its root would make the production build of the other Vue throw out of mount().
    const file = path.join(path.dirname(require.resolve('vue/package.json')), 'dist', 'vue.global.prod.js')
    const other = new Function(`${fs.readFileSync(file, 'utf8')}; return Vue`)()
    assert.notEqual(other.createApp, createApp)

    const warn = console.warn
    console.warn = () => {}
    const el = document.body.appendChild(document.createElement('div'))
    try {
        const app = other.createApp({ render: () => other.h('div', [other.h(lib.Countdown, { deadline: text(90) }), other.h('p', 'after')]) })
        app.mount(el)
        // The rest of the app is there. What the countdown itself shows depends on the Vue
        // version: nothing up to 3.2, cards that stay at 00 from 3.3 on.
        assert.equal(el.querySelector('p').textContent, 'after')
        assert.equal(el.querySelectorAll('.flip-clock').length, 1)
        app.unmount()
    } finally {
        console.warn = warn
        el.remove()
    }
})

test('mounts all the same where the animations cannot be skipped', async () => {
    Element.prototype.getAnimations = () => {
        throw new Error('not supported')
    }
    try {
        const view = mount({ deadline: text(90) })
        await nextTick()
        assert.equal(view.digits(), '00:00:01:30')
        assert.deepEqual(view.errors, [])
    } finally {
        delete Element.prototype.getAnimations
    }
})

test('gives the four cards of an instance ids that end in the same UUID', async () => {
    const views = [mount(), mount()]
    await nextTick()
    const ids = (view) => [...view.el.querySelectorAll('.flip-clock__piece')].map((piece) => piece.id)
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    const [first, second] = views.map((view) => ids(view)[0].slice('flip-card-days-'.length))

    assert.match(first, uuid)
    assert.deepEqual(ids(views[0]), ['days', 'hours', 'minutes', 'seconds'].map((unit) => `flip-card-${unit}-${first}`))
    assert.notEqual(first, second)
})

test('the ids are on the cards when the mounted hook of the parent runs, as in 0.1.x', () => {
    const el = document.body.appendChild(document.createElement('div'))
    let seen
    const app = createApp({
        mounted() {
            seen = [...this.$el.querySelectorAll('.flip-clock__piece')].map((piece) => piece.id.replace(/-[0-9a-f-]{36}$/, ''))
        },
        render: () => h('div', [h(lib.Countdown, { showHours: false })]),
    })
    app.mount(el)
    assert.deepEqual(seen, ['flip-card-days', 'flip-card-hours', 'flip-card-minutes', 'flip-card-seconds'])
    app.unmount()
    el.remove()
})

test('flips the card whose number changed, wherever it stands', async () => {
    // Restarting a flip takes the class off and puts it back, which only a mutation observer sees.
    const restarted = (view) => {
        const records = []
        const observer = new window.MutationObserver((list) => records.push(...list))
        observer.observe(view.el, { attributes: true, attributeFilter: ['class'], subtree: true })
        return () => {
            records.push(...observer.takeRecords())
            observer.disconnect()
            return [...new Set(records.map((record) => record.target.id.replace(/^flip-card-|-[0-9a-f-]{36}$/g, '')))].sort()
        }
    }

    const view = mount({ deadline: text(DAY + 2 * 3600 + 3 * 60 + 1) })
    await nextTick()
    let cards = restarted(view)
    await seconds(1)
    assert.deepEqual(cards(), ['seconds'])
    cards = restarted(view)
    await seconds(1)
    assert.deepEqual(cards(), ['minutes', 'seconds'])

    const hidden = mount({ deadline: text(DAY + 2 * 3600 + 3 * 60 + 1), showDays: false, showMinutes: false })
    await nextTick()
    cards = restarted(hidden)
    await seconds(2)
    assert.deepEqual(cards(), ['minutes', 'seconds'], 'a hidden card is flipped all the same, as in 0.1.x')

    // An element that the page put between the cards.
    const root = view.el.querySelector('.flip-clock')
    root.insertBefore(document.createElement('i'), root.children[1])
    root.insertBefore(document.createElement('i'), root.firstChild)
    cards = restarted(view)
    await seconds(1)
    assert.deepEqual(cards(), ['seconds'])
})

test('stops its timer when it is unmounted', async () => {
    const timers = clock.timers
    const view = mount({ deadline: text(3) })
    assert.equal(clock.timers, timers + 1)

    view.unmount()
    mounted.pop()
    await seconds(5)
    assert.equal(clock.timers, timers)
    assert.equal(view.events, 0)
})

test('still exposes what a template ref could read in 0.1.x', async () => {
    const view = mount({ deadline: text(90) })
    await nextTick()
    const { countdown } = view
    assert.equal(countdown.diff, 90)
    assert.equal(countdown.date - countdown.now, 90)
    assert.equal(countdown.twoDigits(5), '05')
    assert.equal(typeof countdown.emit, 'function')
    assert.equal(countdown.show, false)
    assert.ok('interval' in countdown)
    assert.deepEqual(countdown.timeData.map((card) => Object.keys(card)), Array(4).fill(['current', 'previous', 'label', 'elementId', 'show']))
    assert.deepEqual(countdown.timeData.map((card) => card.current), [0, 0, 1, 30])
    assert.match(countdown.timeData[0].elementId, /^flip-card-days-/)
})

test('registers globally as <vue3-flip-countdown>, in every app', async () => {
    for (const plugin of [lib.default, lib.install, lib, lib.default]) {
        const el = document.body.appendChild(document.createElement('div'))
        const app = createApp({ render: () => h(resolveComponent('vue3-flip-countdown'), { deadline: text(90) }) })
        const warnings = []
        app.config.warnHandler = (message) => warnings.push(message)
        app.use(plugin).mount(el)
        await nextTick()
        assert.equal(el.querySelector('.flip-card__top').textContent, '00')
        assert.equal(el.querySelectorAll('.flip-clock__piece').length, 4)
        assert.deepEqual(warnings, [])
        app.unmount()
        el.remove()
    }
})
