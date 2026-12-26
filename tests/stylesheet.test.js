'use strict'

// The stylesheet and the component have to agree: on the class names, on the custom properties
// that carry the colours, and on the rules that were compared with 0.1.6 in a browser.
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
const lib = require('../dist/vue3-flip-countdown.common.js')

const { nextTick } = vue
const { mount, unmountAll } = createMounter(vue, lib.Countdown, clock)

const css = fs.readFileSync(path.join(__dirname, '..', 'dist', 'vue3-flip-countdown.css'), 'utf8')
const unique = (values) => [...new Set(values)].sort()

afterEach(unmountAll)

test('the page gets the stylesheet of dist/vue3-flip-countdown.css', () => {
    assert.equal(document.head.querySelector('style[data-vue3-flip-countdown]').textContent, css.trim())
})

test('the stylesheet has a rule for the classes the component renders, and for no others', async () => {
    const views = [mount({ deadline: text(90) }), mount({ deadline: text(1000 * DAY) }), mount({ deadline: text(10000 * DAY) }), mount({ deadline: text(90), flipAnimation: false })]
    await nextTick()
    const rendered = unique(views.flatMap((view) => [...view.el.querySelectorAll('[class]')].flatMap((element) => [...element.classList])))

    // The selectors are what is left when the declarations are taken out.
    const selectors = css.replace(/\{[^{}]*\}/g, ' ')
    const styled = unique(selectors.match(/\.[A-Za-z_][\w-]*/g).map((name) => name.slice(1)))

    // flip-clock__card has never had a rule of its own.
    assert.deepEqual(styled, rendered.filter((name) => name !== 'flip-clock__card'))
})

test('the stylesheet reads exactly the custom properties the component sets', async () => {
    // The colours on the root element, and the width of a days card with five digits or more.
    const view = mount({ deadline: text(10000 * DAY) })
    await nextTick()
    const styles = [view.root(), ...view.el.querySelectorAll('.flip-card')].map((element) => element.getAttribute('style') || '').join(';')
    const set = unique(styles.match(/--[\w-]+(?=:)/g))
    const used = unique(css.match(/var\(--[\w-]+/g).map((name) => name.slice(4)))
    assert.deepEqual(used, set)
})

test('a card at rest has no animation: every rule that starts one has a rule that takes it away', () => {
    // The rules, by selector. The stylesheet is minified: no rule is nested but @media and @keyframes.
    const rules = new Map()
    css.replace(/([^{}]+)\{([^{}]*)\}/g, (rule, selectors, declarations) => {
        selectors.split(',').forEach((selector) => rules.set(selector.trim(), (rules.get(selector.trim()) || '') + declarations + ';'))
    })
    const animated = [...rules].filter(([selector, declarations]) => /animation:(?!none)/.test(declarations)).map(([selector]) => selector)
    assert.deepEqual(animated, [
        '.flip .flip-card__back[data-v-3d37764e]:before', '.flip .flip-card__back-4digits[data-v-3d37764e]:before',
        '.flip .flip-card__bottom[data-v-3d37764e]', '.flip .flip-card__bottom-4digits[data-v-3d37764e]',
    ])
    animated.forEach((selector) => {
        const atRest = rules.get(selector.replace(/^\.flip /, '.flip.flip--still '))
        assert.match(atRest || '', /animation:none/, selector)
        // the rule comes later in the file and is more specific, so it wins either way
        assert.ok(css.indexOf(selector.replace(/^\.flip /, '.flip.flip--still ')) > css.indexOf(selector), selector)
    })
    // The flap with the earlier value is where the flip leaves it: turned away and not to be seen.
    // A hundredth of a degree is left. A flap that is turned all the way takes up no room, and
    // Chromium then puts the parts of the card into other layers than after a flip: where
    // something around the countdown has a transform, the line between the halves of the card
    // gets fainter. A flap that stops a whole degree short shows as a thin line on a page whose
    // own rules force the opacity of pseudo-elements.
    assert.match(rules.get('.flip.flip--still .flip-card__back[data-v-3d37764e]:before'), /transform:rotateX\(-89\.99deg\);opacity:0/)
    assert.match(css, /@keyframes flipTop-3d37764e\{[^@]*to\{transform:rotateX\(-90deg\);opacity:0\}\}/, 'the last step of the animation of that flap')
})

test('the stylesheet is the one that was compared with 0.1.6 in a browser', () => {
    const checked = fs.readFileSync(path.join(__dirname, 'fixtures', 'vue3-flip-countdown.css'), 'utf8')
    assert.ok(css === checked, 'dist/vue3-flip-countdown.css differs from tests/fixtures/vue3-flip-countdown.css. ' +
        'If the change is intended, look at the cards in a browser, then copy the new file to tests/fixtures.')
})
