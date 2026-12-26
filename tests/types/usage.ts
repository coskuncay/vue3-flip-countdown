// Type-checked by tests/types.test.js: how an app uses the package.
import install, { Countdown, install as namedInstall } from 'vue3-flip-countdown'
import type { CountdownCard, CountdownLabels, CountdownState } from 'vue3-flip-countdown'
import { createApp, defineComponent, h, ref } from 'vue'
import type { Plugin } from 'vue'

const app = createApp({})
app.use(install)
app.use(namedInstall)
app.component('flip-countdown', Countdown)

// The default import can stand in for the module.
app.use(install.install)
app.use(install.default)
app.component('flip-countdown-2', install.Countdown)
const plugin: Plugin = install
void plugin

const labels: CountdownLabels = { days: 'd', hours: 'h' }

export default defineComponent({
    components: { Countdown },
    render() {
        return h(Countdown, {
            deadline: '2030-01-01 00:00:00',
            deadlineISO: '2030-01-01T00:00:00.000Z',
            deadlineDate: new Date(),
            countUp: true,
            stop: false,
            labels,
            mainColor: 'red',
            onTimeElapsed: () => {},
        })
    },
})

h(Countdown)
h(Countdown, {})

// What the component accepts at run time is accepted here: an empty deadline, a listener with a parameter.
h(Countdown, { deadlineISO: null, deadlineDate: null, countdownSize: null, labelSize: null })
h(Countdown, { onTimeElapsed: (payload: unknown) => void payload })

// @ts-expect-error deadline is a string
h(Countdown, { deadline: 5 })
// @ts-expect-error countUp is a boolean
h(Countdown, { countUp: 'yes' })
// @ts-expect-error deadlineDate is a Date
h(Countdown, { deadlineDate: '2030-01-01' })
// @ts-expect-error labels are strings
h(Countdown, { labels: { days: 1 } })

// What a template ref could read in 0.1.x still compiles.
const countdown = ref<InstanceType<typeof Countdown> | null>(null)
if (countdown.value) {
    const left: number = countdown.value.diff
    const deadline: number | null = countdown.value.date
    const cards: CountdownCard[] = countdown.value.timeData
    const text: string = countdown.value.twoDigits(5)
    clearInterval(countdown.value.interval)
    const state: CountdownState = countdown.value
    void [left, deadline, cards, text, state]
    // @ts-expect-error not something the component has
    void countdown.value.nothing
}
