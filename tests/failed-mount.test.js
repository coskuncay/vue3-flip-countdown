'use strict'

// A mount that fails. It has a file, and so a process, of its own: the development build of Vue
// is left in a broken state by an error that is thrown out of mount().
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { installDom } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')

installDom()
const clock = installClock('2030-06-15T10:00:00.250')

const { createApp, h } = require('vue')
const lib = require('../dist/vue3-flip-countdown.common.js')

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
