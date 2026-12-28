'use strict'

// Details of the component in a browser page (jsdom) that tests/countdown.test.js leaves open.
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { installDom, html } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')
const { createMounter } = require('./helpers/mount')
const { DAY, text, iso, face } = require('./helpers/deadline')

installDom()
const clock = installClock('2030-06-15T10:00:00.250')

const vue = require('vue')
const lib = require('../dist/vue3-flip-countdown.common.js')
// The second the package was loaded in: the default deadline is measured from it.
const loaded = Math.trunc(Date.now() / 1000)

const { createApp, nextTick } = vue
const { mount, unmountAll, seconds } = createMounter(vue, lib.Countdown, clock)

afterEach(unmountAll)

test('the default deadline is written like the `deadline` prop, with leading zeros', () => {
    // 32 days and 10 seconds after the clock of this file, whatever day the tests are run on.
    assert.equal(lib.Countdown.props.deadline.default, '2030-07-17 10:00:10')
})

test('the default deadline is 32 days and 10 seconds after the package was loaded, not after the mount', async () => {
    await seconds(3)
    const passed = Math.trunc(Date.now() / 1000) - loaded
    assert.ok(passed >= 3)

    const view = mount()
    await nextTick()
    assert.equal(view.digits(), face(32 * DAY + 10 - passed))
})

test('renders the markup of 0.1.x without the flip animation, without labels and with a hidden card', async () => {
    const view = mount({ deadline: text(DAY + 2 * 3600 + 3 * 60 + 4), flipAnimation: false, showLabels: false, showHours: false })
    await nextTick()

    const card = (unit, value, hidden) =>
        `<span class="flip-clock__piece flip" data-v-3d37764e="" id="flip-card-${unit}-ID"${hidden ? ' style="display: none;"' : ''}>` +
        `<div data-v-3d37764e=""><span class="no-animation__card" data-v-3d37764e="">${value}</span></div><!----></span>`

    // One class is new: the cards came to their values without a flip, where 0.1.x played one.
    assert.deepEqual(view.still(), [true, true, true, true])
    assert.equal(
        html(view.el).replace(/ flip--still/g, ''),
        '<div class="flip-clock" data-v-3d37764e="" style="--74563187: #EC685C; --67c89d8f: #EC685C; --2d4d4d0a: #222222; --03f557d4: #222222; --26359bf9: #393939;">' +
            card('days', '01') + card('hours', '02', true) + card('minutes', '03') + card('seconds', '04') +
            '</div>'
    )
    assert.deepEqual(view.warnings, [])
})

test('the days card is wide from 1000 days on', async () => {
    const classes = (view) => [...view.pieces()[0].querySelectorAll('b')].map((b) => b.className).join(' ')

    const view = mount({ deadline: text(1000 * DAY + 1) })
    await nextTick()
    assert.equal(view.digits(), '1000:00:00:01')
    assert.equal(classes(view), 'flip-card__top-4digits flip-card__bottom-4digits flip-card__back-4digits flip-card__back-bottom-4digits')

    await seconds(2)
    assert.equal(view.digits(), '999:23:59:59')
    assert.equal(classes(view), 'flip-card__top flip-card__bottom flip-card__back flip-card__back-bottom')
})

test('from five digits on, the days card is as wide as the number needs', async () => {
    const card = (view) => view.pieces()[0].querySelector('.flip-card')
    const others = (view) => view.pieces().slice(1).map((piece) => piece.querySelector('.flip-card'))

    const view = mount({ deadline: text(10000 * DAY + 1), countdownSize: '2rem' })
    await nextTick()
    assert.equal(view.digits(), '10000:00:00:01')
    assert.equal(card(view).className, 'flip-clock__card flip-card flip-card--wide')
    assert.equal(card(view).style.getPropertyValue('--flip-card-width'), '3.21em')
    assert.equal(card(view).style.fontSize, '2rem')
    others(view).forEach((other) => {
        assert.equal(other.className, 'flip-clock__card flip-card')
        assert.equal(other.style.getPropertyValue('--flip-card-width'), '')
    })

    await seconds(2)
    assert.equal(view.digits(), '9999:23:59:59')
    assert.equal(card(view).className, 'flip-clock__card flip-card')
    assert.equal(card(view).style.getPropertyValue('--flip-card-width'), '')
    assert.equal(card(view).style.fontSize, '2rem')

    const long = mount({ deadlineISO: iso(-123456 * DAY), countUp: true })
    await nextTick()
    assert.equal(long.digits(), '123456:00:00:00')
    assert.equal(card(long).style.getPropertyValue('--flip-card-width'), '3.76em')
    assert.equal(card(long).getAttribute('style'), '--flip-card-width: 3.76em;')
})

test('every countdown has its own ids: one random UUID for its four cards', async () => {
    const views = [mount({ deadline: text(90) }), mount({ deadline: text(DAY) })]
    await nextTick()

    const format = /^flip-card-(days|hours|minutes|seconds)-([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/
    const uuids = views.map((view) => {
        const ids = view.ids().map((id) => format.exec(id) || [])
        assert.deepEqual(ids.map((id) => id[1]), ['days', 'hours', 'minutes', 'seconds'], `ids: ${view.ids()}`)
        assert.equal(new Set(ids.map((id) => id[2])).size, 1, 'the four cards share one UUID, as in 0.1.x')
        return ids[0][2]
    })
    assert.notEqual(uuids[0], uuids[1])

    await seconds(1)
    assert.equal(views[0].digits(), '00:00:01:29')
    assert.equal(views[1].digits(), '00:23:59:59')
})

test('timeElapsed is emitted without arguments, as in 0.1.x', async () => {
    const view = mount({ deadline: text(2) })
    await seconds(2)
    assert.deepEqual(view.events, [[]])
})

test('the countdown is at zero by the time timeElapsed is emitted', async () => {
    const view = mount({ deadline: text(DAY + 61) })
    await seconds(1)
    const seen = []
    view.onTimeElapsed = () => seen.push([view.countdown.diff, ...view.countdown.timeData.map((card) => card.current)])

    view.state.stop = true
    await nextTick()
    await seconds(1)
    assert.deepEqual(seen, [[0, 0, 0, 0, 0]])
})

test('countUp can be switched while time is left, and never emits timeElapsed', async () => {
    const view = mount({ deadline: text(90) })
    await nextTick()
    assert.equal(view.digits(), '00:00:01:30')

    view.state.countUp = true
    await nextTick()
    assert.equal(view.digits(), '00:00:00:00', 'until the first tick, at once')

    view.state.countUp = false
    await nextTick()
    assert.equal(view.digits(), '00:00:01:30')

    await seconds(1)
    assert.equal(view.digits(), '00:00:01:29')

    view.state.countUp = true
    await nextTick()
    assert.equal(view.digits(), '00:00:01:29', 'after that, with the next tick')
    await seconds(1)
    assert.equal(view.digits(), '00:00:00:00')

    view.state.countUp = false
    await nextTick()
    await seconds(1)
    assert.equal(view.digits(), '00:00:01:27')
    assert.deepEqual(view.events, [])
})

test('labels can be taken away after it was mounted', async () => {
    const view = mount({ deadline: text(90) })
    await nextTick()

    view.state.labels = null
    await seconds(1)
    assert.deepEqual(view.errors, [])
    assert.deepEqual(view.labels(), ['', '', '', ''])
    assert.equal(view.digits(), '00:00:01:29')
})

test('keeps counting and flipping while it is not in the document', async () => {
    const view = mount({ deadline: text(DAY + 1) }, document.createElement('div'))
    await nextTick()
    view.clearFlips()

    await seconds(2)
    assert.deepEqual(view.errors, [])
    assert.equal(view.digits(), '00:23:59:59')
    assert.deepEqual(view.flipped(), [true, true, true, true])
})

test('the timer runs once a second', () => {
    const { setInterval } = globalThis
    const delays = []
    globalThis.setInterval = (callback, delay) => {
        delays.push(delay)
        return setInterval(callback, delay)
    }
    try {
        mount({ deadline: text(90) })
    } finally {
        globalThis.setInterval = setInterval
    }
    assert.deepEqual(delays, [1000])
})

test('install() registers the component once per app, however often it is called', () => {
    const app = createApp({})
    const warnings = []
    app.config.warnHandler = (message) => warnings.push(message)
    const registered = []
    const { component } = app
    app.component = (...args) => {
        if (args.length > 1) {
            registered.push(args[0])
        }
        return component.apply(app, args)
    }

    lib.install(app)
    lib.install(app)
    lib.default(app)
    assert.deepEqual(registered, ['vue3-flip-countdown'])
    assert.deepEqual(warnings, [])
    assert.equal(lib.install.installed, true, 'the flag 0.1.x set is still set')
})
