'use strict'

// Mounts the component in the page of helpers/dom.js and keeps what a test wants to look at.
// `vue` is the Vue module and `component` the component of the build under test; both have to be
// loaded after the page and the clock were installed, which is why they are passed in.
function createMounter(vue, component, clock) {
    const { createApp, h, nextTick, reactive } = vue
    const mounted = []

    // `target` is the element to mount in; by default a new <div> at the end of <body>.
    function mount(props = {}, target = document.body.appendChild(document.createElement('div'))) {
        const el = target
        const state = reactive({ ...props })
        // events: one entry per timeElapsed, holding the arguments it was emitted with.
        // onTimeElapsed: set it to run something at the moment the event is emitted.
        const view = { el, state, events: [], errors: [], warnings: [], onTimeElapsed: null }
        const onTimeElapsed = (...args) => {
            view.events.push(args)
            if (view.onTimeElapsed) {
                view.onTimeElapsed()
            }
        }
        const app = createApp({
            render: () => h(component, { ...state, ref: 'countdown', onTimeElapsed }),
        })
        app.config.errorHandler = (error) => view.errors.push(error.message)
        app.config.warnHandler = (message) => view.warnings.push(message)
        const root = app.mount(el)
        view.app = app
        view.countdown = root.$refs.countdown
        view.root = () => el.querySelector('.flip-clock')
        view.pieces = () => [...el.querySelectorAll('.flip-clock__piece')]
        view.digits = () => view.pieces().map((piece) => piece.querySelector('b, .no-animation__card').textContent).join(':')
        view.back = () => view.pieces().map((piece) => piece.querySelector('b:nth-of-type(3)').getAttribute('data-value')).join(':')
        view.labels = () => [...el.querySelectorAll('.flip-clock__slot')].map((label) => label.textContent)
        view.ids = () => view.pieces().map((piece) => piece.id)
        // Which cards carry the class that plays the flip animation.
        view.flipped = () => view.pieces().map((piece) => piece.classList.contains('flip'))
        // Which of them rest at the end of their flip: moved without the animation.
        view.still = () => view.pieces().map((piece) => piece.classList.contains('flip--still'))
        // Takes the class away, so that the next look at flipped() shows the flips since now.
        view.clearFlips = () => view.pieces().forEach((piece) => piece.classList.remove('flip', 'flip--still'))
        view.unmount = () => {
            app.unmount()
            el.remove()
        }
        mounted.push(view)
        return view
    }

    // For afterEach: unmounts what the test left mounted.
    function unmountAll() {
        mounted.splice(0).forEach((view) => view.unmount())
    }

    // Lets a second pass and Vue render the result.
    async function seconds(count) {
        for (let i = 0; i < count; i++) {
            clock.tick(1000)
            await nextTick()
        }
    }

    return { mount, unmountAll, seconds }
}

// True when both lists hold the very same nodes. (assert.deepEqual on DOM nodes compares their
// shape, not their identity, and can take the process down when it prints a difference.)
function sameNodes(actual, expected) {
    return actual.length === expected.length && actual.every((node, i) => node === expected[i])
}

module.exports = { createMounter, sameNodes }
