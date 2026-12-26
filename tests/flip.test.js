'use strict'

// Which cards flip, and when. jsdom plays no animation, so these tests look at the class that
// starts the animation and at the steps that make a browser start it again.
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { installDom } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')
const { createMounter, sameNodes } = require('./helpers/mount')
const { DAY, text } = require('./helpers/deadline')

installDom()
const clock = installClock('2030-06-15T10:00:00.250')

const vue = require('vue')
const lib = require('../dist/vue3-flip-countdown.common.js')

const { createApp, h, nextTick } = vue
const { mount, unmountAll, seconds } = createMounter(vue, lib.Countdown, clock)

afterEach(unmountAll)

test('only the cards whose value changed flip', async () => {
    const view = mount({ deadline: text(61) })
    await nextTick()
    assert.equal(view.digits(), '00:00:01:01')
    assert.deepEqual(view.flipped(), [false, false, true, true], 'when it is mounted')

    view.clearFlips()
    await seconds(1)
    assert.equal(view.digits(), '00:00:01:00')
    assert.deepEqual(view.flipped(), [false, false, false, true], 'a second later')

    view.clearFlips()
    await seconds(1)
    assert.equal(view.digits(), '00:00:00:59')
    assert.deepEqual(view.flipped(), [false, false, true, true], 'when the minute changes')
})

test('a card that flips again has its animation started over', async () => {
    const view = mount({ deadline: text(90) })
    await nextTick()
    const card = view.pieces()[3]
    assert.ok(card.classList.contains('flip'))

    // A CSS animation only starts over when the class is taken away, the browser works out the
    // layout (reading offsetWidth makes it do that) and the class is put back.
    const offsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    const reads = []
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
        configurable: true,
        get() {
            reads.push({ element: this, flip: this.classList.contains('flip') })
            return 0
        },
    })
    try {
        await seconds(1)
    } finally {
        if (offsetWidth) {
            Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth)
        } else {
            delete HTMLElement.prototype.offsetWidth
        }
    }
    assert.equal(view.digits(), '00:00:01:29')
    assert.equal(reads.length, 1, 'the layout is worked out once, for the card that changed')
    assert.ok(reads[0].element === card)
    assert.equal(reads[0].flip, false, 'the class is off at that moment')
    assert.ok(card.classList.contains('flip'), 'and on again afterwards')
})

test('at zero the seconds card flips once, from its last value (0.1.x flipped it a second time)', async () => {
    const view = mount({ deadline: text(2) })
    await seconds(1)
    view.clearFlips()

    await seconds(1)
    assert.equal(view.digits(), '00:00:00:00')
    assert.equal(view.back(), '00:00:00:01')
    assert.deepEqual(view.flipped(), [false, false, false, true])
    assert.equal(view.countdown.timeData[3].current, 0)

    view.clearFlips()
    await seconds(3)
    assert.deepEqual(view.flipped(), [false, false, false, false])
    assert.equal(view.countdown.timeData[3].current, 0)
})

test('stop flips the cards that were running to zero, once', async () => {
    const view = mount({ deadline: text(DAY + 62) })
    await seconds(1)
    assert.equal(view.digits(), '01:00:01:01')

    view.state.stop = true
    await nextTick()
    view.clearFlips()
    await seconds(1)
    assert.equal(view.digits(), '00:00:00:00')
    assert.equal(view.back(), '01:00:01:01')
    assert.deepEqual(view.flipped(), [true, false, true, true])

    view.clearFlips()
    await seconds(3)
    assert.deepEqual(view.flipped(), [false, false, false, false])
})

test('nothing flips when there is no time left from the start', async () => {
    const views = [mount({ deadline: text(-3600) }), mount({ deadline: text(DAY), stop: true })]
    await seconds(3)
    views.forEach((view) => {
        assert.equal(view.digits(), '00:00:00:00')
        assert.deepEqual(view.flipped(), [false, false, false, false])
    })
})

test('finishes the animations of its own cards when it is mounted, and no others', async () => {
    const calls = []
    Element.prototype.getAnimations = function (options) {
        const call = { element: this, options, finished: [] }
        calls.push(call)
        return ['flipTop-3d37764e', 'flipBottom-3d37764e', 'fadeIn'].map((animationName) => ({ animationName, finish: () => call.finished.push(animationName) }))
    }
    try {
        const view = mount({ deadline: text(DAY) })
        await nextTick()
        assert.equal(calls.length, 1)
        assert.ok(calls[0].element === view.root(), 'the root element of the component is asked, not the page or the element around it')
        assert.deepEqual(calls[0].options, { subtree: true }, 'the animations run on the cards inside the root element')
        assert.deepEqual(calls[0].finished, ['flipTop-3d37764e', 'flipBottom-3d37764e'], 'every flip is finished, and nothing that the page animates')

        await seconds(2)
        assert.equal(calls.length, 1, 'later flips are played')
    } finally {
        delete Element.prototype.getAnimations
    }
})

test('new labels keep the cards: same elements, same order, same state', async () => {
    const view = mount({ deadline: text(DAY + 2 * 3600 + 3 * 60 + 4), labels: { days: 'a', hours: 'b', minutes: 'c', seconds: 'd' } })
    await nextTick()
    const pieces = view.pieces()
    const ids = view.ids()
    pieces[1].classList.remove('flip')

    view.state.labels = { days: 'b', hours: 'a', minutes: 'd', seconds: 'c' }
    await nextTick()
    assert.deepEqual(view.labels(), ['b', 'a', 'd', 'c'])
    assert.ok(sameNodes(view.pieces(), pieces), 'the cards are not created again or moved')
    assert.deepEqual(view.ids(), ids)
    assert.equal(view.digits(), '01:02:03:04')
    assert.deepEqual(view.flipped(), [true, false, true, true])
    assert.deepEqual(view.warnings, [])
})

test('the first flip of a card does not make the browser work out the layout', async () => {
    // Starting an animation over needs that; a card that has not flipped yet has nothing to start
    // over, and a page with many countdowns would pay for it card by card.
    const offsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    let reads = 0
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
        configurable: true,
        get() {
            reads++
            return 0
        },
    })
    try {
        const view = mount({ deadline: text(DAY + 2 * 3600 + 3 * 60 + 4) })
        await nextTick()
        assert.deepEqual(view.flipped(), [true, true, true, true])
        assert.equal(reads, 0)
        await seconds(1)
        assert.equal(reads, 1, 'the second flip of the seconds card does')
    } finally {
        if (offsetWidth) {
            Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth)
        } else {
            delete HTMLElement.prototype.offsetWidth
        }
    }
})

test('many countdowns that are mounted together look at the animations of the page once', async () => {
    const el = document.body.appendChild(document.createElement('div'))
    const outside = document.body.appendChild(document.createElement('b'))
    const finished = []
    let perElement = 0
    let perDocument = 0
    Element.prototype.getAnimations = () => {
        perElement++
        return []
    }
    document.getAnimations = () => {
        perDocument++
        const animation = (animationName, target) => ({ animationName, effect: { target }, finish: () => finished.push(`${animationName} in ${target.parentElement.className || target.tagName}`) })
        const card = el.querySelector('.flip-card__back')
        // one flip inside a countdown, a flip somewhere else on the page, and another animation inside a countdown
        return [animation('flipTop-3d37764e', card), animation('flipTop-3d37764e', outside), animation('fadeIn', card)]
    }
    const app = createApp({ render: () => Array.from({ length: 40 }, (_, i) => h(lib.Countdown, { key: i, deadline: text(DAY + i) })) })
    try {
        app.mount(el)
        await nextTick()
        assert.equal(el.querySelectorAll('.flip-clock').length, 40)
        assert.deepEqual([perDocument, perElement], [1, 0])
        assert.deepEqual(finished, ['flipTop-3d37764e in flip-clock__card flip-card'], 'and finish the flips of the countdowns only')
    } finally {
        delete Element.prototype.getAnimations
        delete document.getAnimations
        app.unmount()
        el.remove()
        outside.remove()
    }
})
