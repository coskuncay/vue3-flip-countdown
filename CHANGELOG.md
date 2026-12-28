# Changelog

## 0.2.0

An update for 0.1.x that keeps the component, its props and event, the markup, the class names, the stylesheet and the file names in `dist`. An app that uses 0.1.6 as documented needs no change. The few places where an app can notice a difference are listed under [Worth checking when you upgrade](#worth-checking-when-you-upgrade).

A project that depends on `^0.1.6` stays on 0.1.x until it asks for the new version:

```
npm i vue3-flip-countdown@latest
yarn add vue3-flip-countdown@latest
pnpm add vue3-flip-countdown@latest
```

A page that loads the package from a CDN without a version in the address moves to 0.2.0 by itself once it is published. Put `@0.1.6` in the address to stay.

### Fixed

- The cards show the time left as soon as the component is mounted. They used to show `00` for the first second ([#8](https://github.com/coskuncay/vue3-flip-countdown/issues/8)).
- The countdown follows `deadlineISO` and `deadlineDate` when they change, as it already did for `deadline`: at the next tick the cards flip from the old time to the new one ([#4](https://github.com/coskuncay/vue3-flip-countdown/issues/4)). `labels` and the `show…` props can change as well.
- The package can be imported and rendered on the server. `document is not defined` in Nuxt is gone ([#6](https://github.com/coskuncay/vue3-flip-countdown/issues/6)).
- `vue` is a peer dependency now, so the component always runs on the Vue of the app. Some installs gave the package a second copy of Vue, and the component rendered nothing ([#5](https://github.com/coskuncay/vue3-flip-countdown/issues/5)).
- `app.use()` registers the component in every app instead of only in the first one, which matters for server-side rendering and tests.
- No error any more when a value changes while the component is not in the document, e.g. inside `<KeepAlive>`.
- A countdown that is mounted with an invalid deadline starts as soon as it is given a valid one, and an invalid new `deadline` no longer turns the cards into `NaN`: the countdown keeps the last valid deadline. The errors are the same as before. A `deadlineISO` or `deadlineDate` that cannot be read after the component was mounted raises none, as before, and is passed over.
- The seconds card no longer plays a flip from `00` to `00` one second after a countdown that has already ended is mounted.

### Added

- `countUp` prop: shows the time elapsed since the deadline ([#1](https://github.com/coskuncay/vue3-flip-countdown/issues/1), based on [#11](https://github.com/coskuncay/vue3-flip-countdown/pull/11) by Anomalous-Sentiment).
- TypeScript declarations ([#9](https://github.com/coskuncay/vue3-flip-countdown/issues/9)).
- An ES module build (`module` field) next to the CommonJS and UMD builds.
- `dist/vue3-flip-countdown.css`, the stylesheet as a file. It is still added to the page automatically. A page that links a copy of the file has to update the copy together with the JavaScript.
- The days card grows for numbers of five digits and more (27 years and up), which used to run over its edge. Counting up from a date long ago makes them likely.

### Changed

- The package no longer bundles moment, uuid and core-js. The minified build went from 365 kB to 13 kB, and the package from 446 kB to 18 kB.
- The build runs on current Node versions (Rollup), and `npm test` runs a test suite.
- `dist/demo.html`, `babel.config.js` and `vue.config.js` are no longer part of the package.

### Unchanged on purpose

- `timeElapsed` is emitted exactly when it was before: when a tick of the clock finds no time left and the tick before it found some. So it is not emitted when the deadline has already passed at the moment the component is mounted ([#10](https://github.com/coskuncay/vue3-flip-countdown/issues/10)), and nothing that happens before the first tick can emit it. The README shows how to handle a deadline that has passed.
- `stop` shows zeros and emits `timeElapsed`, as before.
- The markup, the ids and the class names are those of 0.1.x, and a card whose number has changed has the class `flip`. One class is new next to it: `flip--still`, on a card that is on screen without having just flipped. That is every card that got its number when the component was mounted or when a prop changed before the first tick, a hidden card that is shown again, and every card that has flipped when `flipAnimation` is switched on or `<KeepAlive>` brings the component back. It goes away with the next flip of the card. No animation runs on such a card, so the first `animationstart` and `animationend` events that reach the page from the countdown come with the first tick, as they did. (A countdown that takes over markup from the server is the exception: its cards are on screen with `00` and flip to the time left when it is mounted.)
- From the first tick on, a new deadline, `stop` and `countUp` take effect at the next tick of the clock, as a new `deadline` did before.

### Worth checking when you upgrade

- **A `deadlineISO` or `deadlineDate` that changes.** 0.1.x read these two props once, when the component was mounted. They are followed now, as `deadline` always was. An app that changes one of them sees the countdown move to the new deadline, and `timeElapsed` can be emitted again when that one is reached.
- **A deadline worked out from the current time inside a template.** For the same reason `:deadlineDate="new Date(Date.now() + 60000)"` is a new deadline every time the parent renders, and the countdown starts over. If the parent renders often, it never reaches zero. If the `timeElapsed` handler itself changes something that the parent shows, the countdown reaches zero, starts over and emits `timeElapsed` again, once for every period. Work the deadline out once, in `data()` or `setup()`. (A `deadline` written like this has always behaved so.)
- **The first second.** The cards no longer show `00` and flip to the time left after a second; they show it at once, and a prop that changes during that second shows at once too. A component that is mounted without a deadline and given one later therefore shows the built-in default (32 days) until then, where it used to show `00` for up to a second. Mount it with `v-if` once the deadline is known.
- **Props that used to be read once.** `labels`, `showDays`, `showHours`, `showMinutes` and `showSeconds` are applied when they change after mount.
- **The class attribute of a card.** A card that has not flipped since it came on screen has `flip flip--still` where 0.1.x had `flip` (or, during the first second, no class yet), see above. A selector for `.flip` still matches; one that compares the whole attribute (`[class="flip-clock__piece flip"]`), or a test that does, sees the difference.
- **A copy of the styles.** A page that carries its own copy of the styles of 0.1.x, because its Content-Security-Policy keeps the package from adding them, has to replace it with `dist/vue3-flip-countdown.css`. With the old styles the cards flip from `00` when the component is mounted.
- **Vue.** The package needs Vue 3.2 or newer, as 0.1.x did in practice. On Vue 3.0 or 3.1, where 0.1.x installed but showed nothing, npm now moves `vue` to a current 3.x if the range in the app allows it (`^3.1.0` does), and refuses the upgrade (`ERESOLVE`) if `vue` is pinned. The package no longer installs `vue` itself, so `vue` has to be in the dependencies of the app, which it nearly always is; if a build with Yarn 1 cannot find `vue` after the upgrade, add it there. With a pre-release of Vue other than 3.6, npm may need `--legacy-peer-deps`. In a workspace that holds several versions of Vue, the package now runs on the one that the package manager puts next to it, see Troubleshooting in the README.
- **TypeScript.** The package has its own types now. A `declare module 'vue3-flip-countdown'` shim still works but hides them, so remove it; a `// @ts-expect-error` above the import has to go.
- **ESLint.** With `eslint-plugin-import`, `import Countdown from 'vue3-flip-countdown'` is reported by `import/no-named-as-default`, because the default export is the plugin and `Countdown` is also the name of the component export. Give the default import another name, as the README does now.
- **More than one app on a page.** `app.use()` used to register the component only in the first app. Every app gets it now.
- **Template refs.** What a ref to the component exposes (`diff`, `date`, `timeData` and so on) was never documented and can still be read. Setting `diff` from outside no longer does anything.
