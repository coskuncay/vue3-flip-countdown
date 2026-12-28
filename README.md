# vue3-flip-countdown

> Customize Countdown timer with Flip Animation for [Vue](https://vuejs.org/ "Vue Homepage") 3.x

> [vue3-flip-countdown.netlify.app](https://vue3-flip-countdown.netlify.app/)


<p align="center">
  
![Netlify Status](https://api.netlify.com/api/v1/badges/69e11230-2c8b-4725-9540-7c0a861294e4/deploy-status)
  <img src="https://img.shields.io/npm/l/vue3-flip-countdown" />
  <a href="https://github.com/vuejs/awesome-vue"><img src="https://cdn.rawgit.com/sindresorhus/awesome/d7305f38d29fed78fa85652e3a63e154dd8e8829/media/badge.svg"/></a>
  <a href="https://www.npmjs.com/package/vue3-flip-countdown"><img src="https://img.shields.io/npm/v/vue3-flip-countdown"/> 
   <img src="https://img.shields.io/npm/dt/vue3-flip-countdown"/></a>
  <a href="https://vuejs.org/"><img src="https://img.shields.io/badge/vue-3.x-brightgreen.svg"/></a>
</p>


## [Demo](https://vue3-flip-countdown.netlify.app/)


<a href="https://vue3-flip-countdown.netlify.app/" target="_blank"><img src="https://user-images.githubusercontent.com/29631083/142426544-536cc337-106b-4f3f-ba09-85f1062e3c5c.gif" width="800"/></a>


## Table of contents
  

- [Demo](#demo)
- [Installation](#installation)
- [Global Usage](#global-usage)
- [Single File Component Usage](#single-file-component-usage)
- [Emits](#emits)
- [Props](#props)
- [Counting up](#counting-up)
- [Nuxt and server-side rendering](#nuxt-and-server-side-rendering)
- [Usage from a CDN](#usage-from-a-cdn)
- [TypeScript](#typescript)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [References](#references)
- [Requirements](#requirements)
- [License](#license)

## Installation

```
npm i vue3-flip-countdown --save
```

## Global Usage
main.js
```js
import { createApp } from 'vue'
import App from './App.vue'
import FlipCountdown from 'vue3-flip-countdown'
createApp(App).use(FlipCountdown).mount('#app')
```

App.vue
```js
<template>
  <vue3-flip-countdown />
</template>

<script>

export default {
  name: 'App',
  components: {
  }
}
</script>
```

## Single File Component Usage
```vue
<template>
  <Countdown />
</template>

<script>
import {Countdown} from 'vue3-flip-countdown'
export default {
  name: 'App',
  components: {
    Countdown
  }
}
</script>
```

## Emits

| Name | Description | 
| --- | --- |
| timeElapsed | emitted once when the countdown reaches zero, or when `stop` is set while time is left | 

The event has no arguments. If the deadline is moved to a later time afterwards, the countdown runs again and emits `timeElapsed` again when it ends.

`timeElapsed` is emitted when a tick of the countdown finds no time left and the tick before it found some. So it is not emitted when the deadline has already passed at the moment the component is mounted, or passes before two ticks have run, which can be up to two seconds later. If you need to know that, compare the deadline with the current time yourself:

```vue
<template>
  <Countdown v-if="!expired" :deadlineISO="deadline" @timeElapsed="expired = true" />
  <p v-else>Time is up!</p>
</template>

<script>
import {Countdown} from 'vue3-flip-countdown'
export default {
  components: {
    Countdown
  },
  data() {
    const deadline = '2030-12-31T23:59:59.000Z'
    return {
      deadline,
      expired: new Date(deadline) <= new Date(),
    }
  },
  mounted() {
    // the event does not come for a deadline that passes before the countdown has ticked twice,
    // so a timer waits for the deadline as well (a timer cannot wait longer than 24 days)
    const left = new Date(this.deadline) - new Date()
    if (left < 2 ** 31) {
      setTimeout(() => { this.expired = true }, Math.max(left, 0))
    }
  }
}
</script>
```

## Props

| Name | Type | Default | 
| --- | --- | --- |
| deadlineISO | String<br>YYYY-MM-DDTHH:mm:ss.sssZ |  | 
| deadline | String<br>YYYY-MM-DD HH:mm:ss | 32d,0h,0m,10s | 
| deadlineDate | Date |  | 
| countdownSize | String | 3rem | 
| labelSize | String | 1.2rem | 
| countUp | Boolean | false |
| flipAnimation | Boolean | true |
| mainColor | String | '#EC685C' |
| secondFlipColor | String | props.mainColor | 
| mainFlipBackgroundColor | String | '#222222' | 
| secondFlipBackgroundColor | String | '#393939' |
| labelColor | String | '#222222' |
| showLabels | Boolean | true |
| stop | Boolean |  |
| showDays | Boolean | true |
| showHours | Boolean | true |
| showMinutes | Boolean | true |
| showSeconds | Boolean | true |
| labels | Object | {days: 'Days',hours: 'Hours',minutes: 'Minutes',seconds: 'Seconds',} |

Use one of `deadlineISO`, `deadlineDate` or `deadline`. If more than one is given, `deadlineISO` wins over `deadlineDate`, which wins over `deadline`. That is when the component is mounted. Afterwards the countdown follows the prop that changes; if several change at the same time, the same order decides.

The props can change while the component is on the page. The cards move once a second, so a new deadline, `stop` and `countUp` show at the next tick: the cards flip from the old time to the new one. (Until the first tick after the component is mounted they show at once.)

Setting `deadlineISO` or `deadlineDate` to an empty value, or to one that cannot be read as a date, changes nothing: the countdown keeps the deadline it has. `deadline` is stricter, as it always was: without a value it goes back to the default of 32 days, and an empty or unreadable one raises an error. The countdown then keeps running on the deadline it has. (A development build of Vue stops updating the app after an error that nothing handles, as it does for any error in a watcher.) To take the countdown away while its deadline is loading, use `v-if`.

Because the deadline is followed, pass a value that stays the same from one render to the next. A deadline worked out from the current time inside the template is a new deadline every time the parent renders, and the countdown starts over:

```vue
<!-- starts over whenever the parent renders -->
<Countdown :deadlineDate="new Date(Date.now() + 60000)" />

<!-- worked out once -->
<Countdown :deadlineDate="deadline" />
```

```js
data() {
  return { deadline: new Date(Date.now() + 60000) }
}
```

The days card grows with the number of days: three digits fit the regular card, and it gets wider for each digit after that.

## Counting up

With `countUp` the component shows the time that has passed since the deadline, instead of the time that is left until it. Before the deadline it shows zeros.

```vue
<Countdown deadlineISO="2021-11-16T00:00:00.000Z" countUp />
```

`timeElapsed` is not emitted while counting up. `stop` shows zeros, and the count continues from the time that has really passed when `stop` is taken away again. Give it a deadline: the default one is 32 days ahead, so without one the cards show zeros.

## Nuxt and server-side rendering

The time left depends on the clock of the visitor, so render the component on the client:

```vue
<template>
  <ClientOnly>
    <Countdown deadline="2030-12-31 23:59:59" />
  </ClientOnly>
</template>

<script setup>
import { Countdown } from 'vue3-flip-countdown'
</script>
```

Without `<ClientOnly>` the server renders the cards with `00` and the browser flips them to the time left. The styles are added by JavaScript, so in that case also load the stylesheet to have the cards styled before the page becomes interactive:

```js
// nuxt.config.js
export default defineNuxtConfig({
  css: ['vue3-flip-countdown/dist/vue3-flip-countdown.css'],
})
```

The file holds the same styles that the JavaScript adds, so it is only needed for this case and for a page whose Content-Security-Policy forbids inline styles, where the styles that the JavaScript adds are blocked. If you copy the file somewhere, take it from the same version of the package as the JavaScript: the two belong together.

## Usage from a CDN

```html
<script src="https://unpkg.com/vue@3"></script>
<script src="https://unpkg.com/vue3-flip-countdown@0.2"></script>

<div id="app">
  <vue3-flip-countdown deadline="2030-12-31 23:59:59"></vue3-flip-countdown>
</div>

<script>
  Vue.createApp({}).use(window['vue3-flip-countdown']).mount('#app')
</script>
```

In a template that is written in the HTML page itself, like this one, prop names have to be in kebab-case: `count-up`, `main-color`, `show-days`. `deadlineISO` is `deadline-i-s-o` there.

## TypeScript

Type declarations are included, no `declare module` is needed. If the project has a `declare module 'vue3-flip-countdown'` from the time before the package had types, remove it: it takes precedence, and everything stays `any`.

The component that `app.use()` registers globally is typed in templates once it is declared, in a `.d.ts` file of the project:

```ts
declare module 'vue' {
  interface GlobalComponents {
    'vue3-flip-countdown': typeof import('vue3-flip-countdown')['Countdown']
  }
}
export {}
```

## Troubleshooting

**The countdown shows nothing, or stays at 00.** The app has two copies of Vue, and the countdown runs on the other one. The browser console says so. `npm ls vue` (or `yarn why vue`) shows where they come from. Since 0.2.0 the package uses the `vue` of the app, so updating the package is usually enough. In a workspace with several Vue versions, point the bundler at one copy:

```js
// vite.config.js (@vitejs/plugin-vue 4 and newer does this itself for the browser build)
export default { resolve: { dedupe: ['vue'] } }

// webpack.config.js (with Vue CLI: under configureWebpack in vue.config.js)
const path = require('path')
module.exports = { resolve: { alias: { vue: path.dirname(require.resolve('vue/package.json')) } } }
```

## Development

```
npm install
npm test
```

`npm test` builds `dist` and runs the tests in `tests`. `npm run build` only builds. The tests need Node 20.19, 22.13, or 24 and newer.

`npm run test:vue` runs the same tests on older versions of Vue, down to 3.2.0, each installed in a temporary directory. `npm run test:vue -- 3.4.38` runs them on the version named.

# References

- [vue2-flip-countdown](https://github.com/philipjkim/vue2-flip-countdown)
- [vuejs-countdown](https://github.com/getanwar/vuejs-countdown)
- [Demo for 'Flip clock & countdown, Vue'](https://codepen.io/shshaw/pen/BzObXp)

## Requirements

- [Vue](https://vuejs.org/) version **3.2** or newer

## License

[MIT](https://choosealicense.com/licenses/mit/) Copyright (c) 2021, [Emre Coşkunçay](https://github.com/coskuncay)
