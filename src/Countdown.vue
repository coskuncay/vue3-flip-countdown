<template>
<div class="flip-clock" :style="cssVars">
    <template v-for="(data, idx) in timeData" :key="idx">
        <span class="flip-clock__piece" :id="data.elementId" v-show="data.show">
            <div v-if="flipAnimation">
                <span :class="flipCardClass(idx)" :style="flipCardStyle(idx)">
                    <b :class="cardClass('flip-card__top', idx)">{{twoDigits(data.current)}}</b>
                    <b :class="cardClass('flip-card__bottom', idx)" :data-value="twoDigits(data.current)"></b>
                    <b :class="cardClass('flip-card__back', idx)" :data-value="twoDigits(data.previous)"></b>
                    <b :class="cardClass('flip-card__back-bottom', idx)" :data-value="twoDigits(data.previous)"></b>
                </span>
            </div>
            <div v-else>
                <span class="no-animation__card">{{twoDigits(data.current)}}</span>
            </div>
            <span v-if="showLabels" class="flip-clock__slot" :style="labelSize ? `font-size:${labelSize}` : ''">{{ data.label }}</span>
        </span>
    </template>
</div>
</template>

<script>
import {
    computed,
    getCurrentInstance,
    onActivated,
    onBeforeMount,
    onDeactivated,
    onMounted,
    onUnmounted,
    onUpdated,
    toRefs,
    ref,
    watch
} from 'vue'

const units = ['days', 'hours', 'minutes', 'seconds'];

const pad = (value) => (value < 10 ? '0' : '') + value;

// Formats a date as "YYYY-MM-DD HH:mm:ss" in local time, the format of the `deadline` prop.
const formatDeadline = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

// The default deadline is 32 days and 10 seconds after this module was loaded.
const defaultDeadline = () => {
    const d = new Date();
    d.setDate(d.getDate() + 32);
    d.setTime(d.getTime() + 10 * 1000);
    return formatDeadline(d);
};

// A random id in the format of a version 4 UUID, which is what the card ids of 0.1.x ended in.
const uniqueId = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const random = Math.floor(Math.random() * 16);
    return (c === 'x' ? random : (random % 4) + 8).toString(16);
});

// Said once: the component is rendered by another copy of Vue than the one imported above.
let warnedAboutVue = false;

// The names of the two animations of a flip. The stylesheet ends them with the scope id.
const flipAnimation = /^flip(Top|Bottom)-/;

// Elements whose flips are to be finished, collected until the code that is running is done.
// A page with many countdowns mounts them in one go: looking at the animations of the page
// once for all of them, instead of once for each, keeps that quick.
let unfinished = [];

const finish = (animation) => {
    try {
        animation.finish();
    } catch (e) {
        // then it plays
    }
}

// Whether an animation runs on one of some elements, or on something inside one.
const runsIn = (animation, elements) => {
    for (let node = animation.effect && animation.effect.target; node; node = node.parentNode) {
        if (elements.has(node)) {
            return true;
        }
    }
    return false;
}

const finishFlips = () => {
    const elements = unfinished;
    unfinished = [];
    try {
        // One element is asked itself. Several are sorted by the document, shadow root or
        // detached tree they are in, and that is asked once for all of them.
        const places = new Map();
        elements.forEach((el) => {
            const place = elements.length > 1 && el.getRootNode ? el.getRootNode() : el;
            places.set(place, (places.get(place) || new Set()).add(el));
        });
        places.forEach((inside, place) => {
            if (!place.getAnimations) {
                inside.forEach((el) => {
                    el.getAnimations({ subtree: true }).forEach((animation) => {
                        if (flipAnimation.test(animation.animationName)) {
                            finish(animation);
                        }
                    });
                });
                return;
            }
            place.getAnimations({ subtree: true }).forEach((animation) => {
                if (flipAnimation.test(animation.animationName) && (inside.has(place) || runsIn(animation, inside))) {
                    finish(animation);
                }
            });
        });
    } catch (e) {
        // Where the browser cannot do this, the flips play.
    }
}

// Jumps to the end of the flip animations that are running on an element and below it, before
// the page is painted again. An animation that the page runs on the component is left alone.
const skipFlips = (el) => {
    if (el && el.getAnimations) {
        if (!unfinished.length) {
            Promise.resolve().then(finishFlips);
        }
        unfinished.push(el);
    }
}

export default {
    name: 'vue3-flip-countdown',
    emits: ["timeElapsed"],
    setup(props, {
        emit
    }) {
        const {
            deadline,
            stop,
            countUp,
            showDays,
            showHours,
            showMinutes,
            showSeconds,
            labels,
            deadlineDate,
            deadlineISO
        } = toRefs(props);

        // The element this instance is about to take over, if the server rendered its markup.
        const instance = getCurrentInstance();
        const serverEl = instance && instance.vnode && instance.vnode.el;

        // The root element. It is read from the instance rather than through a template ref:
        // a ref would stop the whole app from mounting where the component is rendered by
        // another copy of Vue than the one this file imports. The element of what was rendered
        // comes first: up to Vue 3.2.25, `$el` is something else after hydration in <KeepAlive>.
        const rootElement = () => {
            const el = instance && ((instance.subTree && instance.subTree.el) || (instance.proxy && instance.proxy.$el));
            return el && el.children ? el : null;
        }

        // With two copies of Vue in the app there is no instance here, the hooks below are
        // never called and the cards stay as they are. The page says why.
        if (!instance && !warnedAboutVue && typeof console !== 'undefined') {
            warnedAboutVue = true;
            console.error('[vue3-flip-countdown] The countdown cannot run: the app renders it with another copy of Vue than the one this package imports. Make sure the app is built with a single copy of "vue".');
        }

        let now = ref(Math.trunc(new Date().getTime() / 1000));
        let date = ref(null);
        let interval = ref(null);
        let diff = ref(0);
        let show = ref(false);
        let timeData = ref([{
                current: 0,
                previous: 0,
                label: labels.value.days,
                elementId: undefined,
                show: showDays.value,
            },
            {
                current: 0,
                previous: 0,
                label: labels.value.hours,
                elementId: undefined,
                show: showHours.value,
            },
            {
                current: 0,
                previous: 0,
                label: labels.value.minutes,
                elementId: undefined,
                show: showMinutes.value,
            },
            {
                current: 0,
                previous: 0,
                label: labels.value.seconds,
                elementId: undefined,
                show: showSeconds.value,
            },
        ]);

        // The colors are passed to the stylesheet as custom properties. Their names and
        // their order are the ones 0.1.x generated, so the markup and the stylesheet stay the same.
        const cssVars = computed(() => ({
            '--74563187': props.secondFlipColor,
            '--67c89d8f': props.mainColor,
            '--2d4d4d0a': props.labelColor,
            '--03f557d4': props.mainFlipBackgroundColor,
            '--26359bf9': props.secondFlipBackgroundColor,
        }));

        // The days card is wider once it has to show four digits.
        const cardClass = (name, idx) => {
            return idx === 0 && timeData.value[0].current >= 1000 ? name + '-4digits' : name;
        }

        // From five digits on it grows with the number: one more digit, one digit wider.
        const moreDigits = (idx) => (idx === 0 ? Math.max(String(timeData.value[0].current).length - 4, 0) : 0);

        const flipCardClass = (idx) => {
            return moreDigits(idx) ? 'flip-clock__card flip-card flip-card--wide' : 'flip-clock__card flip-card';
        }

        const flipCardStyle = (idx) => {
            const size = props.countdownSize ? `font-size:${props.countdownSize}` : '';
            const digits = moreDigits(idx);
            return digits ? `${size ? size + ';' : ''}--flip-card-width:${(2.65 + 0.556 * digits).toFixed(2)}em` : size;
        }

        const twoDigits = (value) => {
            if (value != undefined) {
                if (value.toString().length <= 1) {
                    return '0' + value.toString();
                }
                return value.toString();
            } else {
                return '00';
            }
        }

        // The element of a card. It is found by its id, as in 0.1.x, but only among the cards
        // of this instance, which also works while the component is not in the document.
        const cardElement = (idx) => {
            const el = rootElement();
            const children = el ? el.children : [];
            const id = timeData.value[idx].elementId;
            for (let i = 0; i < children.length; i++) {
                if (children[i].id === id) {
                    return children[i];
                }
            }
        }

        // Plays the flip animation of a card. One that has played before starts over when the
        // class is taken away, the layout is worked out and the class is put back.
        const flip = (idx) => {
            const el = cardElement(idx);
            if (el) {
                if (el.classList.contains('flip')) {
                    el.classList.remove('flip');
                    void el.offsetWidth;
                }
                el.classList.add('flip');
            }
        }

        const updateTime = (idx, newValue) => {
            const d = timeData.value[idx];
            if (newValue !== d.current) {
                d.previous = d.current;
                d.current = newValue;
                flip(idx);
            }
        }

        const updateAllCards = () => {
            updateTime(0, days.value);
            updateTime(1, hours.value);
            updateTime(2, minutes.value);
            updateTime(3, seconds.value);
        }

        // Time left at the last tick. `timeElapsed` is decided from one tick to the next and
        // starts from zero, as in 0.1.x: it takes a tick that saw time left, then one that sees none.
        let counted = 0;
        // The first tick is over. From then on, the cards only move with the clock.
        let ticked = false;
        let mounted = false;
        let hydrated = false;

        // Works out the time to show at a second and moves the cards to it. At a tick it also
        // emits `timeElapsed` when a countdown drops to zero: the deadline is reached, or `stop`
        // is set while time is left. Counting up never emits it, nor does switching to or from it.
        const update = (isTick, second) => {
            const left = date.value - second;
            // No deadline, no time left: `date` is not a number after an invalid deadline.
            const value = stop.value || !date.value ? 0 : Math.max(countUp.value ? -left : left, 0);
            diff.value = value;
            updateAllCards();
            if (isTick) {
                const remaining = countUp.value ? 0 : value;
                const elapsed = !countUp.value && remaining === 0 && counted !== 0;
                counted = remaining;
                if (elapsed) {
                    emit('timeElapsed');
                }
            }
        }

        // Brings the cards up to date right away, without a flip: when the component is mounted
        // and for what changes before the first tick. 0.1.x showed 00 during that second.
        // Server-rendered cards are on screen showing 00, so those do flip. `now` is left to
        // the timer, so that the first tick is the same one that 0.1.x had.
        const showNow = () => {
            update(false, Math.trunc(new Date().getTime() / 1000));
            if (!hydrated) {
                skipFlips(rootElement());
            }
        }

        const startTimer = () => {
            interval.value = setInterval(() => {
                now.value = Math.trunc(new Date().getTime() / 1000);
            }, 1000);
        }

        // A tick: the cards move once a second, with the clock. From the first tick on, what
        // changes in between (a deadline, `stop`, `countUp`) is shown by the next one, as a
        // new `deadline` was in 0.1.x.
        watch(now, (second) => {
            ticked = true;
            update(true, second);
        });

        watch([stop, countUp], () => {
            if (mounted && !ticked) {
                showNow();
            }
        })

        const toSeconds = (epoch) => Math.trunc(epoch / 1000);

        // Two values of `deadlineDate` for the same moment: a template that says `new Date(…)`
        // makes a new object at every render.
        const sameMoment = (a, b) => a === b || (a != null && b != null && typeof a === 'object' && typeof b === 'object' && +a === +b);

        // The countdown follows the deadline prop that changes: `deadlineISO` before
        // `deadlineDate` before `deadline`, if more than one does. 0.1.x did not look at the
        // first two after it was mounted, so those never raise an error here: one that is
        // emptied, or cannot be read, is passed over and the countdown keeps the deadline it has.
        watch([deadline, deadlineISO, deadlineDate], ([endTime, iso, dateValue], [oldEndTime, oldIso, oldDateValue]) => {
            let time = iso && iso !== oldIso ? toSeconds(Date.parse(iso)) : 0;
            if (!time && dateValue != null && !sameMoment(dateValue, oldDateValue)) {
                time = toSeconds(Date.parse(dateValue));
            }
            if (!time && endTime !== oldEndTime) {
                time = toSeconds(Date.parse(endTime.replace(/-/g, '/')));
                if (!time) {
                    throw new Error("Invalid props value, correct the 'deadline'");
                }
            }
            if (!time) {
                return;
            }
            date.value = time;
            if (mounted) {
                // A countdown that was mounted with an invalid deadline has no timer yet.
                if (!interval.value) {
                    startTimer();
                }
                if (!ticked) {
                    showNow();
                }
            }
        })

        watch(() => {
            const names = labels.value || {};
            return units.map((unit) => names[unit]);
        }, (names) => {
            names.forEach((name, idx) => {
                timeData.value[idx].label = name;
            });
        })

        // An element that comes back on screen starts its animations over, so a card that is
        // shown again would replay its last flip. The same goes for the whole component when
        // <KeepAlive> brings it back.
        const shownAgain = [];

        watch([showDays, showHours, showMinutes, showSeconds], (visible, hidden) => {
            visible.forEach((value, idx) => {
                timeData.value[idx].show = value;
                if (value && !hidden[idx]) {
                    shownAgain.push(idx);
                }
            });
        })

        // By now the render has put the cards back on screen.
        onUpdated(() => {
            shownAgain.splice(0).forEach((idx) => skipFlips(cardElement(idx)));
        });

        // <KeepAlive> also calls this hook when the component is mounted, which is not a return.
        let deactivated = false;

        onDeactivated(() => {
            deactivated = true;
        });

        onActivated(() => {
            if (deactivated) {
                deactivated = false;
                skipFlips(rootElement());
            }
        });

        let seconds = computed(() => {
            return Math.trunc(diff.value) % 60;
        });

        let minutes = computed(() => {
            return Math.trunc(diff.value / 60) % 60;
        });
        let hours = computed(() => {
            return Math.trunc(diff.value / 60 / 60) % 24;
        });
        let days = computed(() => {
            return Math.trunc(diff.value / 60 / 60 / 24);
        });

        // The ids of the cards. All four end in the same random part, as in 0.1.x.
        const assignIds = () => {
            const id = uniqueId();
            timeData.value.forEach((d, idx) => {
                d.elementId = `flip-card-${units[idx]}-${id}`;
            });
        }

        onMounted(() => {
            if (diff.value !== 0) {
                show.value = true;
            }
            mounted = true;
            // Hydration takes over the element of the server; any other mount creates its own.
            hydrated = !!serverEl && serverEl === rootElement();
            // Markup from the server has no ids, and the render that took it over had none
            // either. They are put on the cards right here, for what runs before the next
            // render: the first flip, and the mounted hook of the parent.
            if (!timeData.value[0].elementId) {
                assignIds();
            }
            const scopeId = instance && instance.type && instance.type.__scopeId;
            const root = rootElement();
            const pieces = [].filter.call(root ? root.children : [], (el) => el.classList.contains('flip-clock__piece') && (!scopeId || el.hasAttribute(scopeId)));
            timeData.value.forEach((d, idx) => {
                if (pieces[idx] && pieces[idx].id !== d.elementId) {
                    pieces[idx].id = d.elementId;
                }
            });
            // A valid deadline that arrived since the check in onBeforeMount failed.
            if (!interval.value && date.value) {
                startTimer();
            }
            showNow();
        });

        // `deadlineISO` wins over `deadlineDate`, which wins over `deadline`.
        onBeforeMount(() => {
            // Not when markup from the server is about to be taken over: it has no ids, and
            // the first render in the browser has to match it.
            if (!serverEl) {
                assignIds();
            }
            if (!deadline.value) {
                throw new Error("Missing props 'deadline'");
            }
            const endTime = deadline.value;
            let epoch = Date.parse(endTime.replace(/-/g, '/'));
            if (deadlineDate.value != null) {
                epoch = Date.parse(deadlineDate.value)
            }
            if (deadlineISO.value) {
                epoch = Date.parse(deadlineISO.value);
            }
            date.value = Math.trunc(epoch / 1000);
            if (!date.value) {
                throw new Error("Invalid props value, correct the 'deadline'");
            }
            startTimer();
        });

        onUnmounted(() => {
            clearInterval(interval.value);
        });

        return {
            now,
            date,
            interval,
            diff,
            show,
            timeData,
            twoDigits,
            emit,
            cssVars,
            cardClass,
            flipCardClass,
            flipCardStyle,
        }
    },
    props: {
        deadline: {
            type: String,
            required: false,
            default: defaultDeadline(),
        },
        deadlineISO: {
            type: String,
            required: false,
        },
        deadlineDate: {
            type: Date,
            required: false,
        },
        countdownSize: {
            type: String,
            required: false,
            // default:"2.2rem"
        },

        labelSize: {
            type: String,
            required: false,
            // default:"2.2rem"
        },
        stop: {
            type: Boolean,
            required: false,
        },
        countUp: {
            type: Boolean,
            required: false,
            default: false,
        },
        flipAnimation: {
            type: Boolean,
            required: false,
            default: true,
        },
        showDays: {
            type: Boolean,
            required: false,
            default: true,
        },
        showHours: {
            type: Boolean,
            required: false,
            default: true,
        },
        showMinutes: {
            type: Boolean,
            required: false,
            default: true,
        },
        showSeconds: {
            type: Boolean,
            required: false,
            default: true,
        },
        showLabels: {
            type: Boolean,
            required: false,
            default: true,
        },
        labels: {
            type: Object,
            required: false,
            default: function () {
                return {
                    days: 'Days',
                    hours: 'Hours',
                    minutes: 'Minutes',
                    seconds: 'Seconds',
                };
            },
        },
        mainColor: {
            type: String,
            default: '#EC685C'
        },
        secondFlipColor: {
            type: String,
            default: (props) => props.mainColor,
        },
        mainFlipBackgroundColor: {
            type: String,
            default: '#222222'
        },
        secondFlipBackgroundColor: {
            type: String,
            default: '#393939'
        },
        labelColor: {
            type: String,
            default: '#222222'
        }

    },

};
</script>

<style lang="less" scoped>
@mainColor: var(--67c89d8f);
@labelColor: var(--2d4d4d0a);
@mainFlipBackgroundColor: var(--03f557d4);
@secondFlipColor: var(--74563187);
@secondFlipBackgroundColor: var(--26359bf9);

.no-animation__card {
    font-weight: 500;
    font-size: 2rem;
    line-height: 1.5;
    display: block;
    color: @mainColor;
}

.flip-clock {
    text-align: center;
    perspective: 600px;
    margin: 0 auto;

    *,
    :before,
    :after {
        box-sizing: border-box;
    }
}

.flip-clock__piece {
    display: inline-block;
    margin: 0 0.2vw;

    @media (min-width: 1000px) {
        margin: 0 5px;
    }
}

.flip-clock__slot {
    font-size: 1rem;
    line-height: 1.5;
    display: block;
    color: @labelColor;
}

@halfHeight: 0.72em;
@borderRadius: 0.15em;

.flip-card {
    display: block;
    position: relative;
    padding-bottom: @halfHeight;
    font-size: 2.25rem;
    line-height: 0.95;
}

@media (min-width: 1000px) {
    .flip-clock__slot {
        font-size: 1.2rem;
    }

    .flip-card {
        font-size: 3rem;
    }
}

.flip-card__top,
.flip-card__bottom,
.flip-card__back-bottom,
.flip-card__back::before,
.flip-card__back::after {
    display: block;
    height: @halfHeight;
    color: @mainColor;
    background: @mainFlipBackgroundColor;
    padding: 0.23em 0.15em 0.4em;
    border-radius: @borderRadius @borderRadius 0 0;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    transform-style: preserve-3d;
    width: 2.1em;
    height: @halfHeight;
}

.flip-card__top-4digits,
.flip-card__bottom-4digits,
.flip-card__back-bottom-4digits,
.flip-card__back-4digits::before,
.flip-card__back-4digits::after {
    display: block;
    height: @halfHeight;
    color: @mainColor;
    background: @mainFlipBackgroundColor;
    padding: 0.23em 0.15em 0.4em;
    border-radius: @borderRadius @borderRadius 0 0;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    transform-style: preserve-3d;
    width: 2.65em;
    height: @halfHeight;
}

// Five digits and more: the component sets the width that the number needs.
.flip-card--wide {
    .flip-card__top-4digits,
    .flip-card__bottom-4digits,
    .flip-card__back-bottom-4digits,
    .flip-card__back-4digits::before,
    .flip-card__back-4digits::after {
        width: var(--flip-card-width);
    }
}

.flip-card__bottom,
.flip-card__back-bottom,
.flip-card__bottom-4digits,
.flip-card__back-bottom-4digits {
    color: @secondFlipColor;
    position: absolute;
    top: 50%;
    left: 0;
    border-top: solid 1px #000;
    background: @secondFlipBackgroundColor;
    border-radius: 0 0 @borderRadius @borderRadius;
    pointer-events: none;
    overflow: hidden;
    z-index: 2;
}

.flip-card__back-bottom,
.flip-card__back-bottom-4digits {
    z-index: 1;
}

.flip-card__bottom::after,
.flip-card__back-bottom::after,
.flip-card__bottom-4digits::after,
.flip-card__back-bottom-4digits::after {
    display: block;
    margin-top: -@halfHeight;
}

.flip-card__back::before,
.flip-card__bottom::after,
.flip-card__back-bottom::after,
.flip-card__back-4digits::before,
.flip-card__bottom-4digits::after,
.flip-card__back-bottom-4digits::after {
    content: attr(data-value);
}

.flip-card__back,
.flip-card__back-4digits {
    position: absolute;
    top: 0;
    height: 100%;
    left: 0;
    pointer-events: none;
}

.flip-card__back::before,
.flip-card__back-4digits::before {
    position: relative;
    overflow: hidden;
    z-index: -1;
}

.flip .flip-card__back::before,
.flip .flip-card__back-4digits::before {
    z-index: 1;
    animation: flipTop 0.3s cubic-bezier(0.37, 0.01, 0.94, 0.35);
    animation-fill-mode: both;
    transform-origin: center bottom;
}

.flip .flip-card__bottom,
.flip .flip-card__bottom-4digits {
    transform-origin: center top;
    animation-fill-mode: both;
    animation: flipBottom 0.6s cubic-bezier(0.15, 0.45, 0.28, 1);
}

@keyframes flipTop {
    0% {
        transform: rotateX(0deg);
        z-index: 2;
    }

    0%,
    99% {
        opacity: 1;
    }

    100% {
        transform: rotateX(-90deg);
        opacity: 0;
    }
}

@keyframes flipBottom {

    0%,
    50% {
        z-index: -1;
        transform: rotateX(90deg);
        opacity: 0;
    }

    51% {
        opacity: 1;
    }

    100% {
        opacity: 1;
        transform: rotateX(0deg);
        z-index: 5;
    }
}
</style>
