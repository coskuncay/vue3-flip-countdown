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

export default install

export {
    install,
    Countdown,
}
