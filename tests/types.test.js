'use strict'

// The type declarations, checked the way an app's compiler sees them.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

test('the declarations accept the documented usage and reject wrong prop types', (t) => {
    let tsc
    try {
        tsc = require.resolve('typescript/bin/tsc')
    } catch (e) {
        t.skip('typescript is not installed')
        return
    }
    const result = spawnSync(process.execPath, [tsc, '-p', path.join(__dirname, 'types')], { encoding: 'utf8' })
    assert.equal(result.status, 0, result.stdout + result.stderr)
})
