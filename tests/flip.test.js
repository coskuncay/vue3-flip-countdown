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

test('a card that was moved without a flip plays the next one from the start', async () => {
    const view = mount({ deadline: text(DAY + 2 * 3600 + 3 * 60 + 4) })
    await nextTick()
    assert.deepEqual(view.flipped(), [true, true, true, true])
    assert.deepEqual(view.still(), [true, true, true, true], 'at rest: the stylesheet starts no animation for these')

    // The class that keeps the animation away goes together with `flip`, before the layout is
    // worked out. Only then is `flip` put back: the browser has seen the card without both.
    const offsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    const reads = []
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
        configurable: true,
        get() {
            reads.push([this, this.className])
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
    const card = view.pieces()[3]
    assert.equal(reads.length, 1)
    assert.ok(reads[0][0] === card)
    assert.equal(reads[0][1], 'flip-clock__piece')
    assert.equal(card.className, 'flip-clock__piece flip')
    assert.deepEqual(view.still(), [true, true, true, false], 'the cards that did not move stay at rest')
})

test('a card moved several times before the first tick still rests, with the class once', async () => {
    const view = mount({ deadline: text(DAY + 2 * 3600 + 3 * 60 + 4) })
    await nextTick()
    view.state.deadline = text(2 * DAY + 5 * 3600 + 6 * 60 + 7)
    await nextTick()
    view.state.stop = true
    await nextTick()
    view.state.stop = false
    await nextTick()
    assert.equal(view.digits(), '02:05:06:07')
    assert.deepEqual(view.pieces().map((piece) => piece.className), Array(4).fill('flip-clock__piece flip flip--still'))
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
        assert.equal(reads, 1, 'the flip of the seconds card at the first tick does')
    } finally {
        if (offsetWidth) {
            Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth)
        } else {
            delete HTMLElement.prototype.offsetWidth
        }
    }
})

test('mounting many countdowns asks the browser for no layout and no animations', async () => {
    // Either would be worked out once for every countdown, before the page is painted.
    const el = document.body.appendChild(document.createElement('div'))
    const offsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    let asked = 0
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
        configurable: true,
        get() {
            asked++
            return 0
        },
    })
    Element.prototype.getAnimations = document.getAnimations = () => {
        asked++
        return []
    }
    const app = createApp({ render: () => Array.from({ length: 40 }, (_, i) => h(lib.Countdown, { key: i, deadline: text(DAY + 1 + i) })) })
    try {
        app.mount(el)
        await nextTick()
        assert.equal(el.querySelectorAll('.flip-clock').length, 40)
        assert.equal(el.querySelectorAll('.flip-clock__piece.flip.flip--still').length, 80, 'the days and seconds cards of each were moved')
        assert.equal(asked, 0)
    } finally {
        if (offsetWidth) {
            Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth)
        } else {
            delete HTMLElement.prototype.offsetWidth
        }
        delete Element.prototype.getAnimations
        delete document.getAnimations
        app.unmount()
        el.remove()
    }
})
