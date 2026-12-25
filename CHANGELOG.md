# Changelog

## 0.2.0

A drop-in update for 0.1.x. The component, its props and event, the markup, the class names, the stylesheet and the file names in `dist` are the same; nothing has to change in an app that uses 0.1.6.

### Fixed

- The cards show the time left as soon as the component is mounted. They used to show `00` for the first second ([#8](https://github.com/coskuncay/vue3-flip-countdown/issues/8)).
- The countdown follows `deadline`, `deadlineISO` and `deadlineDate` when they change, and the cards flip to the new time ([#4](https://github.com/coskuncay/vue3-flip-countdown/issues/4)). `labels` and the `show…` props can change as well.
- The package can be imported and rendered on the server. `document is not defined` in Nuxt is gone ([#6](https://github.com/coskuncay/vue3-flip-countdown/issues/6)).
- `vue` is a peer dependency now, so the component always runs on the Vue of the app. Some installs gave the package a second copy of Vue, and the component rendered nothing ([#5](https://github.com/coskuncay/vue3-flip-countdown/issues/5)).
- `app.use()` registers the component in every app instead of only in the first one, which matters for server-side rendering and tests.
- No error any more when a value changes while the component is not in the document, e.g. inside `<KeepAlive>`.

### Added

- `countUp` prop: shows the time elapsed since the deadline ([#1](https://github.com/coskuncay/vue3-flip-countdown/issues/1), based on [#11](https://github.com/coskuncay/vue3-flip-countdown/pull/11) by Anomalous-Sentiment).
- TypeScript declarations ([#9](https://github.com/coskuncay/vue3-flip-countdown/issues/9)).
- An ES module build (`module` field) next to the CommonJS and UMD builds.
- `dist/vue3-flip-countdown.css`, the stylesheet as a file. It is still added to the page automatically.

### Changed

- The package no longer bundles moment, uuid and core-js. The minified build went from 365 kB to 10 kB.
- The build runs on current Node versions (Rollup), and `npm test` runs a test suite.

### Unchanged on purpose

- `timeElapsed` is not emitted when the deadline has already passed at the moment the component is mounted ([#10](https://github.com/coskuncay/vue3-flip-countdown/issues/10)). The README shows how to handle that case.
- `stop` shows zeros and emits `timeElapsed`, as before.
