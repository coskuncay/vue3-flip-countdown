# Changelog

## 0.2.0

An update for 0.1.x that keeps the component, its props and event, the markup, the class names, the stylesheet and the file names in `dist`. An app that uses 0.1.6 as documented needs no change. The few places where an app can notice a difference are listed under [Worth checking when you upgrade](#worth-checking-when-you-upgrade).

A project that depends on `^0.1.6` stays on 0.1.x until it asks for the new version:

```
npm i vue3-flip-countdown@latest
yarn add vue3-flip-countdown@latest
pnpm add vue3-flip-countdown@latest
```

### Fixed

- The cards show the time left as soon as the component is mounted. They used to show `00` for the first second ([#8](https://github.com/coskuncay/vue3-flip-countdown/issues/8)).
- The countdown follows `deadlineISO` and `deadlineDate` when they change, as it already did for `deadline`: at the next tick the cards flip from the old time to the new one ([#4](https://github.com/coskuncay/vue3-flip-countdown/issues/4)). `labels` and the `show…` props can change as well.
- The package can be imported and rendered on the server. `document is not defined` in Nuxt is gone ([#6](https://github.com/coskuncay/vue3-flip-countdown/issues/6)).
- `vue` is a peer dependency now, so the component always runs on the Vue of the app. Some installs gave the package a second copy of Vue, and the component rendered nothing ([#5](https://github.com/coskuncay/vue3-flip-countdown/issues/5)).
- `app.use()` registers the component in every app instead of only in the first one, which matters for server-side rendering and tests.
- No error any more when a value changes while the component is not in the document, e.g. inside `<KeepAlive>`.
- A countdown that is mounted with an invalid deadline starts as soon as it is given a valid one, and an invalid new deadline no longer turns the cards into `NaN`: the countdown keeps the last valid deadline. The errors are the same as before.
- The seconds card no longer plays a flip from `00` to `00` one second after a countdown that has already ended is mounted.

### Added

- `countUp` prop: shows the time elapsed since the deadline ([#1](https://github.com/coskuncay/vue3-flip-countdown/issues/1), based on [#11](https://github.com/coskuncay/vue3-flip-countdown/pull/11) by Anomalous-Sentiment).
- TypeScript declarations ([#9](https://github.com/coskuncay/vue3-flip-countdown/issues/9)).
- An ES module build (`module` field) next to the CommonJS and UMD builds.
- `dist/vue3-flip-countdown.css`, the stylesheet as a file. It is still added to the page automatically.
- The days card grows for numbers of five digits and more (27 years and up), which used to run over its edge. Counting up from a date long ago makes them likely.

### Changed

- The package no longer bundles moment, uuid and core-js. The minified build went from 365 kB to 12 kB, and the package from 446 kB to 16 kB.
- The build runs on current Node versions (Rollup), and `npm test` runs a test suite.
- `dist/demo.html` is no longer part of the package.

### Unchanged on purpose

- `timeElapsed` is emitted exactly when it was before: when a tick of the clock finds no time left and the tick before it found some. So it is not emitted when the deadline has already passed at the moment the component is mounted ([#10](https://github.com/coskuncay/vue3-flip-countdown/issues/10)), and nothing that happens during the first second can emit it. The README shows how to handle a deadline that has passed.
- `stop` shows zeros and emits `timeElapsed`, as before.
- From the first tick on, a new deadline, `stop` and `countUp` take effect at the next tick of the clock, as a new `deadline` did before.

### Worth checking when you upgrade

- **A deadline worked out from the current time inside a template.** 0.1.x read `deadlineISO` and `deadlineDate` once, when the component was mounted. They are followed now, so `:deadlineDate="new Date(Date.now() + 60000)"` is a new deadline every time the parent renders, and the countdown starts over instead of reaching zero. Work the deadline out once, in `data()` or `setup()`. (`deadline` has always behaved like this.)
- **The first second.** The cards no longer show `00` and flip to the time left after a second; they show it at once, and a prop that changes during that second shows at once too. A component that is mounted without a deadline and given one later therefore shows the built-in default (32 days) until then, where it used to show `00` for up to a second. Mount it with `v-if` once the deadline is known.
- **Props that used to be read once.** `labels`, `showDays`, `showHours`, `showMinutes` and `showSeconds` are applied when they change after mount.
- **Vue.** The package needs Vue 3.2 or newer, as 0.1.x did in practice, and no longer installs `vue` itself: `vue` has to be in the dependencies of the app, which it nearly always is. With a pre-release of Vue other than 3.6, npm may need `--legacy-peer-deps`. In a workspace that holds several versions of Vue, the package now runs on the one that the package manager puts next to it, see Troubleshooting in the README.
- **TypeScript.** The package has its own types now. A `declare module 'vue3-flip-countdown'` shim still works but hides them, so remove it; a `// @ts-expect-error` above the import has to go.
- **ESLint.** With `eslint-plugin-import`, `import Countdown from 'vue3-flip-countdown'` is reported by `import/no-named-as-default`, because the default export is the plugin and `Countdown` is also the name of the component export. Give the default import another name, as the README does now.
- **More than one app on a page.** `app.use()` used to register the component only in the first app. Every app gets it now.
- **Template refs.** What a ref to the component exposes (`diff`, `date`, `timeData` and so on) was never documented and can still be read. Setting `diff` from outside no longer does anything.
