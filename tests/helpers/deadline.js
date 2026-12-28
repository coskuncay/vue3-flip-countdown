'use strict'

// Deadlines some seconds away from now, in each of the three forms the component accepts.
// "Now" is the whole second the clock of the test is in.
const DAY = 24 * 60 * 60

const pad = (value) => String(value).padStart(2, '0')

// as a Date, for `deadlineDate`
const at = (seconds) => new Date(Math.trunc(Date.now() / 1000) * 1000 + seconds * 1000)

// as "YYYY-MM-DD HH:mm:ss" in local time, for `deadline`
const text = (seconds) => {
    const d = at(seconds)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

// as an ISO 8601 string, for `deadlineISO`
const iso = (seconds) => at(seconds).toISOString()

// What the four cards show for a number of seconds: "DD:HH:MM:SS".
const face = (seconds) => [Math.trunc(seconds / DAY), Math.trunc(seconds / 3600) % 24, Math.trunc(seconds / 60) % 60, seconds % 60].map(pad).join(':')

module.exports = { DAY, at, text, iso, face }
