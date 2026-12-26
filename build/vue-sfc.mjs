// Rollup plugin that compiles src/Countdown.vue for the published bundles.
//
// The official single-file-component compiler is called directly, instead of going
// through a bundler's Vue plugin, because two things have to stay fixed:
//  - the compiler version (see devDependencies): its output runs on every Vue 3 runtime
//    since 3.2, which is what 0.1.x required as well;
//  - the scoped-style id: the `data-v-…` attribute in the markup and the stylesheet stay
//    the ones 0.1.6 shipped, so CSS written against them by users keeps matching.
//    Change it when the stylesheet stops being compatible with older versions.
import { fileURLToPath } from 'node:url'
import less from 'less'
import { transform } from 'esbuild'

const SCOPE_ID = '3d37764e'

const injectStyle = fileURLToPath(new URL('../src/injectStyle.js', import.meta.url))

// Browsers from 2017 on, all of which run Vue 3.
const cssTargets = ['chrome58', 'edge16', 'firefox57', 'safari11']

export default function vueSfc({ cssFileName }) {
    let css = ''
    let component = null

    return {
        name: 'vue-sfc',

        async transform(source, id) {
            if (!id.endsWith('.vue')) {
                return null
            }
            // One component with one scoped style block is all this plugin handles: there is
            // one scope id and one stylesheet.
            if (component && component !== id) {
                this.error(`build/vue-sfc.mjs compiles a single component, and ${component} is one already`)
            }
            component = id
            // The compiler generates production code only when it is loaded in production mode.
            process.env.NODE_ENV = 'production'
            const { parse, compileScript, compileTemplate, compileStyleAsync, rewriteDefault } = await import('@vue/compiler-sfc')

            const { descriptor, errors } = parse(source, { filename: id, sourceMap: false })
            if (errors.length) {
                this.error(errors[0])
            }

            const script = compileScript(descriptor, { id: SCOPE_ID, isProd: true })

            const template = compileTemplate({
                source: descriptor.template.content,
                filename: id,
                id: SCOPE_ID,
                scoped: true,
                isProd: true,
                compilerOptions: { bindingMetadata: script.bindings },
            })
            if (template.errors.length) {
                this.error(template.errors[0])
            }

            if (descriptor.styles.length !== 1 || !descriptor.styles[0].scoped || descriptor.styles[0].lang !== 'less') {
                this.error('build/vue-sfc.mjs expects exactly one <style lang="less" scoped> block')
            }
            const [style] = descriptor.styles
            const plain = await less.render(style.content, { filename: id })
            const scoped = await compileStyleAsync({
                source: plain.css,
                filename: id,
                id: `data-v-${SCOPE_ID}`,
                scoped: true,
                isProd: true,
            })
            if (scoped.errors.length) {
                this.error(scoped.errors[0])
            }
            css = (await transform(scoped.code, { loader: 'css', minify: true, target: cssTargets })).code.trim()

            return {
                code: [
                    rewriteDefault(script.content, '__sfc__'),
                    template.code,
                    `import __injectStyle__ from ${JSON.stringify(injectStyle)}`,
                    '__sfc__.render = render',
                    `__sfc__.__scopeId = ${JSON.stringify(`data-v-${SCOPE_ID}`)}`,
                    `__injectStyle__(${JSON.stringify(css)})`,
                    'export default __sfc__',
                ].join('\n'),
                map: { mappings: '' },
            }
        },

        // The same stylesheet as a file, for setups that cannot or should not inject it from JavaScript.
        generateBundle() {
            this.emitFile({ type: 'asset', fileName: cssFileName, source: css + '\n' })
        },
    }
}
