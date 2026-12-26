'use strict'

// The component in an app that is built with two copies of Vue (see Troubleshooting in the README).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { installDom } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')

installDom()
installClock('2030-06-15T10:00:00.250')

const { createApp } = require('vue')
const lib = require('../dist/vue3-flip-countdown.common.js')

const text = (seconds) => {
    const d = new Date(Date.now() + seconds * 1000)
    const pad = (value) => String(value).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

test('where another copy of Vue renders it, the app still mounts, as with 0.1.x', () => {
    // The component then does nothing, because its hooks belong to the Vue it imports. A template
    // ref on its root would make the production build of the other Vue throw out of mount().
    const file = path.join(path.dirname(require.resolve('vue/package.json')), 'dist', 'vue.global.prod.js')
    const other = new Function(`${fs.readFileSync(file, 'utf8')}; return Vue`)()
    assert.notEqual(other.createApp, createApp)

    const { warn, error } = console
    const said = []
    console.warn = () => {}
    console.error = (message) => said.push(message)
    const el = document.body.appendChild(document.createElement('div'))
    try {
        const app = other.createApp({ render: () => other.h('div', [other.h(lib.Countdown, { deadline: text(90) }), other.h(lib.Countdown), other.h('p', 'after')]) })
        app.mount(el)
        // The rest of the app is there. What the countdown itself shows depends on the Vue
        // version: nothing up to 3.2, cards that stay at 00 from 3.3 on.
        assert.equal(el.querySelector('p').textContent, 'after')
        assert.equal(el.querySelectorAll('.flip-clock').length, 2)
        app.unmount()
        assert.equal(said.length, 1, 'the page says once why the countdown does not run')
        assert.match(said[0], /another copy of Vue/)
    } finally {
        console.warn = warn
        console.error = error
        el.remove()
    }
})
