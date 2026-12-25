import type { App, ComponentOptionsMixin, DefineComponent, PropType } from 'vue'

/** Text shown under each card. */
export interface CountdownLabels {
    days?: string
    hours?: string
    minutes?: string
    seconds?: string
}

/** The flip countdown component, for local registration. */
export declare const Countdown: DefineComponent<
    {
        /** Deadline as `YYYY-MM-DD HH:mm:ss` in local time. Defaults to 32 days and 10 seconds after the page loaded. */
        deadline: { type: PropType<string>; required: false; default: string }
        /** Deadline as an ISO 8601 string, e.g. `2030-12-31T23:59:59.000Z`. Wins over `deadlineDate` and `deadline`. */
        deadlineISO: { type: PropType<string>; required: false }
        /** Deadline as a `Date`. Wins over `deadline`. */
        deadlineDate: { type: PropType<Date>; required: false }
        /** Font size of the cards, e.g. `3rem`. */
        countdownSize: { type: PropType<string>; required: false }
        /** Font size of the labels, e.g. `1.2rem`. */
        labelSize: { type: PropType<string>; required: false }
        /** Shows zeros instead of the remaining time; a running countdown emits `timeElapsed` when it is set. */
        stop: { type: PropType<boolean>; required: false; default: boolean }
        /** Shows the time elapsed since the deadline instead of the time left until it. */
        countUp: { type: PropType<boolean>; required: false; default: boolean }
        flipAnimation: { type: PropType<boolean>; required: false; default: boolean }
        showDays: { type: PropType<boolean>; required: false; default: boolean }
        showHours: { type: PropType<boolean>; required: false; default: boolean }
        showMinutes: { type: PropType<boolean>; required: false; default: boolean }
        showSeconds: { type: PropType<boolean>; required: false; default: boolean }
        showLabels: { type: PropType<boolean>; required: false; default: boolean }
        labels: { type: PropType<CountdownLabels>; required: false; default: () => CountdownLabels }
        mainColor: { type: PropType<string>; default: string }
        /** Defaults to `mainColor`. */
        secondFlipColor: { type: PropType<string>; default: string }
        mainFlipBackgroundColor: { type: PropType<string>; default: string }
        secondFlipBackgroundColor: { type: PropType<string>; default: string }
        labelColor: { type: PropType<string>; default: string }
    },
    {},
    {},
    {},
    {},
    ComponentOptionsMixin,
    ComponentOptionsMixin,
    {
        /** A countdown reached zero: the deadline was reached, or `stop` was set while time was left. */
        timeElapsed: () => true
    }
>

/** Registers the component globally as `<vue3-flip-countdown>`. */
export declare function install(app: App): void

export default install
