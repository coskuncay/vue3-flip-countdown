import type { App, ComponentOptionsMixin, DefineComponent, PropType } from 'vue'

/** Text shown under each card. */
export interface CountdownLabels {
    days?: string
    hours?: string
    minutes?: string
    seconds?: string
}

/** One of the four cards, as kept by the component. */
export interface CountdownCard {
    current: number
    previous: number
    label: string | undefined
    elementId: string | undefined
    show: boolean
}

/**
 * What a template ref to the component could read in 0.1.x. These are internals, not a
 * documented interface; they are declared so that code which reads them still compiles.
 */
export interface CountdownState {
    /** The current time, in seconds since the epoch. */
    now: number
    /** The deadline, in seconds since the epoch. */
    date: number | null
    /** The timer that moves the countdown once a second. */
    interval: any
    /** The number of seconds shown. */
    diff: number
    show: boolean
    timeData: CountdownCard[]
    twoDigits(value: number | string | null | undefined): string
    emit(event: 'timeElapsed'): void
}

/** The flip countdown component, for local registration. */
export declare const Countdown: DefineComponent<
    {
        /** Deadline as `YYYY-MM-DD HH:mm:ss` in local time. Defaults to 32 days and 10 seconds after the page loaded. */
        deadline: { type: PropType<string>; required: false; default: string }
        /** Deadline as an ISO 8601 string, e.g. `2030-12-31T23:59:59.000Z`. Wins over `deadlineDate` and `deadline`. */
        deadlineISO: { type: PropType<string | null>; required: false }
        /** Deadline as a `Date`. Wins over `deadline`. */
        deadlineDate: { type: PropType<Date | null>; required: false }
        /** Font size of the cards, e.g. `3rem`. */
        countdownSize: { type: PropType<string | null>; required: false }
        /** Font size of the labels, e.g. `1.2rem`. */
        labelSize: { type: PropType<string | null>; required: false }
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
    CountdownState,
    {},
    {},
    {},
    ComponentOptionsMixin,
    ComponentOptionsMixin,
    {
        /** A countdown reached zero: the deadline was reached, or `stop` was set while time was left. No arguments. */
        timeElapsed: (...args: any[]) => void
    }
>

/**
 * The plugin: `app.use()` it to register the component globally as `<vue3-flip-countdown>`.
 * It carries the named exports too, so the default import can be used like the module itself.
 */
export interface CountdownPlugin {
    (app: App): void
    install: CountdownPlugin
    default: CountdownPlugin
    Countdown: typeof Countdown
}

/** Registers the component globally as `<vue3-flip-countdown>`. */
export declare const install: CountdownPlugin

export default install
