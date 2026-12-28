import Countdown from './Countdown.vue'

// Apps the component is registered in. Tracking them one by one, where 0.1.x kept a single
// `install.installed` flag, lets every app use the plugin, e.g. one app per request
// during server-side rendering.
const apps = new WeakSet()

function install(app) {

    if (apps.has(app)) {
        return
    }

    apps.add(app)
    install.installed = true

    app.component(Countdown.name, Countdown)
}

// The default export carries the named exports as well. What `import x from 'vue3-flip-countdown'`
// gives depends on the tool: this function where the ES module is used, the exports object of the
// CommonJS build where Node loads it. `x.Countdown`, `x.install` and `x.default` are there either way.
install.install = install
install.default = install
install.Countdown = Countdown

export default install

export {
    install,
    Countdown,
}
