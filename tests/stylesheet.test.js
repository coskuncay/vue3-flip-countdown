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

test('the stylesheet is the one that was compared with 0.1.6 in a browser', () => {
    const checked = fs.readFileSync(path.join(__dirname, 'fixtures', 'vue3-flip-countdown.css'), 'utf8')
    assert.ok(css === checked, 'dist/vue3-flip-countdown.css differs from tests/fixtures/vue3-flip-countdown.css. ' +
        'If the change is intended, look at the cards in a browser, then copy the new file to tests/fixtures.')
})
