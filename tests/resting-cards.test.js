'use strict'

// The class that rests a card (`flip--still`): what the other test files leave open. Each test
// here fails on a one-line change of src/Countdown.vue that the other tests let through.
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { installDom } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')
const { createMounter } = require('./helpers/mount')
const { DAY, text } = require('./helpers/deadline')

installDom()
const clock = installClock('2030-06-15T10:00:00.250')

const vue = require('vue')
const { renderToString } = require('@vue/server-renderer')
const lib = require('../dist/vue3-flip-countdown.common.js')

const { createApp, createSSRApp, h, nextTick, reactive, withDirectives } = vue
const { mount, unmountAll, seconds } = createMounter(vue, lib.Countdown, clock)

afterEach(unmountAll)

// What the browser is asked while `run` runs: every time the layout is worked out (a read of
// offsetWidth), on which element and with which classes on it at that moment.
async function layoutReads(run) {
    const offsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    const reads = []
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
        configurable: true,
        get() {
            reads.push({ element: this, className: this.className })
            return 0
        },
    })
    try {
        await run()
    } finally {
        if (offsetWidth) {
            Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth)
        } else {
            delete HTMLElement.prototype.offsetWidth
        }
    }
    return reads
}

test('a card that flipped at a tick starts its animation over at every tick after it', async () => {
    // The other tests of this look at the first tick, where the card still rests from the mount.
    // From the second tick on it has `flip` alone, for as long as the countdown runs.
    const view = mount({ deadline: text(90) })
    await seconds(1)
    const card = view.pieces()[3]
    assert.equal(card.className, 'flip-clock__piece flip', 'after its first flip')

    for (const digits of ['00:00:01:28', '00:00:01:27']) {
        const reads = await layoutReads(() => seconds(1))
        assert.equal(view.digits(), digits)
        assert.equal(reads.length, 1, 'the layout is worked out once, for the card that changed')
        assert.ok(reads[0].element === card)
        assert.equal(reads[0].className, 'flip-clock__piece', 'the class is off at that moment')
        assert.equal(card.className, 'flip-clock__piece flip', 'and on again afterwards')
    }
})

test('a card whose element the page has taken out is passed over, the others go on', async () => {
    // 0.1.x looked the element up and did nothing when there was none. A directive on the
    // countdown runs before its mounted hook, so the card is gone when the cards are first moved.
    const el = document.body.appendChild(document.createElement('div'))
    const state = reactive({ deadline: text(DAY + 2 * 3600 + 3 * 60 + 4), showSeconds: true })
    let taken
    const directive = { beforeMount: (root) => { taken = root.removeChild(root.lastElementChild) } }
    const errors = []
    const app = createApp({ render: () => withDirectives(h(lib.Countdown, { ...state }), [[directive]]) })
    app.config.errorHandler = (error) => errors.push(error.message)
    app.config.warnHandler = () => {}
    app.mount(el)
    const classes = () => [...el.querySelectorAll('.flip-clock__piece')].map((piece) => piece.className)
    try {
        await nextTick()
        assert.deepEqual(errors, [], 'when it is mounted')
        assert.deepEqual(classes(), Array(3).fill('flip-clock__piece flip flip--still'))
        assert.equal(taken.className, 'flip-clock__piece')

        state.deadline = text(2 * DAY + 3 * 3600 + 4 * 60 + 5)
        await nextTick()
        assert.deepEqual(errors, [], 'for a change before the first tick')

        clock.tick(1000)
        await nextTick()
        assert.deepEqual(errors, [], 'at a tick')

        state.showSeconds = false
        await nextTick()
        state.showSeconds = true
        await nextTick()
        assert.deepEqual(errors, [], 'when the card is shown again')
        assert.deepEqual(classes(), Array(3).fill('flip-clock__piece flip flip--still'))
    } finally {
        app.unmount()
        el.remove()
    }
})

// The same countdown for the server and for the browser: 1 day, 2 hours, 3 minutes and 4 seconds
// from the second the clock of the tests is in, so every card has a number to move to.
const server = () => {
    const deadline = text(DAY + 2 * 3600 + 3 * 60 + 4)
    return createSSRApp({ render: () => h(lib.Countdown, { deadline }) })
}

test('markup of the server is taken over in an element that is not in the document, too', async () => {
    // What counts is that the cards of the server have no ids yet, not that the page shows them.
    const el = document.createElement('div')
    el.innerHTML = await renderToString(server())
    const fromServer = el.querySelector('.flip-clock')
    const warnings = []
    const app = server()
    app.config.warnHandler = (message) => warnings.push(message)
    app.mount(el)
    try {
        await nextTick()
        assert.ok(el.querySelector('.flip-clock') === fromServer)
        assert.deepEqual(warnings, [], 'no mismatch: the first render has no ids, like the markup')
        assert.deepEqual([...el.querySelectorAll('.flip-clock__piece')].map((piece) => piece.className), Array(4).fill('flip-clock__piece flip'), 'the flip from 00 is played')
    } finally {
        app.unmount()
    }
})

test('cards that the browser built itself during hydration do not flip from 00', async () => {
    // The server sent something else for this place, so Vue throws it away and builds the
    // countdown. Nothing of it was on screen with 00: it is mounted like any other.
    const el = document.body.appendChild(document.createElement('div'))
    el.innerHTML = '<p>loading</p>'
    const app = server()
    app.config.warnHandler = () => {}
    const error = console.error
    console.error = () => {}
    try {
        app.mount(el)
        await nextTick()
    } finally {
        console.error = error
    }
    try {
        const pieces = [...el.querySelectorAll('.flip-clock__piece')]
        assert.equal(pieces.length, 4)
        assert.deepEqual(pieces.map((piece) => piece.className), Array(4).fill('flip-clock__piece flip flip--still'))
        assert.deepEqual(pieces.map((piece) => /^flip-card-(days|hours|minutes|seconds)-[0-9a-f-]{36}$/.test(piece.id)), [true, true, true, true])
    } finally {
        app.unmount()
        el.remove()
    }
})

test('at rest, both kinds of flap are where the flip leaves them and the lower half is only kept from moving', () => {
    // tests/stylesheet.test.js looks at the regular flap. The wide days card (1000 days and more)
    // has rules of its own, and the lower half must stay as the end of the flip shows it.
    const css = fs.readFileSync(path.join(__dirname, '..', 'dist', 'vue3-flip-countdown.css'), 'utf8')
    const rules = new Map()
    css.replace(/([^{}]+)\{([^{}]*)\}/g, (rule, selectors, declarations) => {
        selectors.split(',').forEach((selector) => rules.set(selector.trim(), (rules.get(selector.trim()) || '') + declarations + ';'))
    })
    const declarations = (selector) => (rules.get(selector) || '').split(';').filter(Boolean).sort()
    assert.deepEqual([...rules.keys()].filter((selector) => selector.includes('flip--still')).sort(), [
        '.flip.flip--still .flip-card__back-4digits[data-v-3d37764e]:before', '.flip.flip--still .flip-card__back[data-v-3d37764e]:before',
        '.flip.flip--still .flip-card__bottom-4digits[data-v-3d37764e]', '.flip.flip--still .flip-card__bottom[data-v-3d37764e]',
    ], 'nothing else is changed for a card at rest')
    for (const name of ['flip-card__back', 'flip-card__back-4digits']) {
        assert.deepEqual(declarations(`.flip.flip--still .${name}[data-v-3d37764e]:before`), ['animation:none', 'opacity:0', 'transform:rotateX(-89.99deg)'], name)
    }
    for (const name of ['flip-card__bottom', 'flip-card__bottom-4digits']) {
        assert.deepEqual(declarations(`.flip.flip--still .${name}[data-v-3d37764e]`), ['animation:none'], name)
    }
})
