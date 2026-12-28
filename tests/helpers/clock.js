'use strict'

// A clock the tests move by hand: replaces Date, setInterval and clearInterval.
function installClock(start) {
    const RealDate = Date
    const real = { setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval }
    const timers = new Map()
    let now = new RealDate(start).getTime()
    let nextId = 1

    class FakeDate extends RealDate {
        constructor(...args) {
            if (args.length === 0) {
                super(now)
            } else {
                super(...args)
            }
        }

        static now() {
            return now
        }
    }

    globalThis.Date = FakeDate
    globalThis.setInterval = (callback, delay) => {
        const id = nextId++
        timers.set(id, { callback, delay, at: now + delay })
        return id
    }
    globalThis.clearInterval = (id) => {
        timers.delete(id)
    }

    return {
        get timers() {
            return timers.size
        },
        // Moves the clock forward, running the intervals that come due on the way.
        tick(ms) {
            const end = now + ms
            for (;;) {
                let next = null
                for (const timer of timers.values()) {
                    if (timer.at <= end && (!next || timer.at < next.at)) {
                        next = timer
                    }
                }
                if (!next) {
                    break
                }
                now = next.at
                next.at += next.delay
                next.callback()
            }
            now = end
        },
        restore() {
            globalThis.Date = RealDate
            globalThis.setInterval = real.setInterval
            globalThis.clearInterval = real.clearInterval
        },
    }
}

module.exports = { installClock }
