'use strict'

// Dates, time zones and fractions of a second. This file chooses its own time zone, one that is
// not UTC and not a whole number of hours away from it, and its clock stands three quarters into
// a second. A mix-up of local time and UTC, or of cutting off and rounding, shows here on every
// machine; in the other test files it only shows on a machine that is not set to UTC.
process.env.TZ = 'Asia/Kathmandu'

const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { installDom } = require('./helpers/dom')
const { installClock } = require('./helpers/clock')
const { createMounter } = require('./helpers/mount')
const { DAY, at, text, iso, face } = require('./helpers/deadline')

installDom()
const clock = installClock('2030-06-15T10:00:00.750')

const vue = require('vue')
const lib = require('../dist/vue3-flip-countdown.common.js')
const loaded = Math.trunc(Date.now() / 1000)

const { nextTick } = vue
const { mount, unmountAll, seconds } = createMounter(vue, lib.Countdown, clock)

afterEach(unmountAll)

test('this file runs 5 hours and 45 minutes ahead of UTC', () => {
    assert.equal(new Date().getTimezoneOffset(), -345)
})

test('reads `deadline` as local time', async () => {
    // Noon on the first of July in Kathmandu is 06:15 UTC.
    const left = Date.UTC(2030, 6, 1, 6, 15, 0) / 1000 - Math.trunc(Date.now() / 1000)
    const view = mount({ deadline: '2030-07-01 12:00:00' })
    await nextTick()
    assert.equal(view.digits(), face(left))
})

test('the three forms of the deadline name the same moment', async () => {
    const views = [mount({ deadline: text(90) }), mount({ deadlineISO: iso(90) }), mount({ deadlineDate: at(90) })]
    await nextTick()
    views.forEach((view) => assert.equal(view.digits(), '00:00:01:30'))
})

test('the default deadline is 32 days and 10 seconds ahead in local time', async () => {
    const passed = Math.trunc(Date.now() / 1000) - loaded
    const view = mount()
    await nextTick()
    assert.equal(view.digits(), face(32 * DAY + 10 - passed))
})

test('counts in whole seconds: the clock and the deadline are cut off, never rounded', async () => {
    // The clock stands 750 ms into a second, the deadlines 900 ms.
    const late = new Date(at(90).getTime() + 900)
    const views = [mount({ deadlineISO: late.toISOString() }), mount({ deadlineDate: late })]
    await nextTick()
    views.forEach((view) => assert.equal(view.digits(), '00:00:01:30'))

    await seconds(1)
    views.forEach((view) => assert.equal(view.digits(), '00:00:01:29'))
})

test('hands Date.parse a `deadline` that every browser can read', async () => {
    // Safari does not read "2030-07-01 12:00:00"; with slashes it does, which is what 0.1.x passed on.
    const parsed = []
    const { parse } = Date
    Date.parse = (value) => {
        parsed.push(value)
        return parse(value)
    }
    try {
        const view = mount({ deadline: '2030-07-01 12:00:00' })
        view.state.deadline = '2030-07-02 12:00:00'
        await nextTick()
    } finally {
        delete Date.parse
    }
    assert.deepEqual(parsed, ['2030/07/01 12:00:00', '2030/07/02 12:00:00'])
})
