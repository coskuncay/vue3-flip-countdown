import { readFileSync, rmSync } from 'node:fs'
import { transform } from 'esbuild'
import vueSfc from './build/vue-sfc.mjs'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

const name = 'vue3-flip-countdown'
const banner = `/*! ${pkg.name} v${pkg.version} | ${pkg.license} License | ${pkg.homepage} */`

// Keeps the bundles on ES2015 syntax, which is what Vue 3 itself needs, so that bundlers
// which do not transpile dependencies (webpack 4, for one) can parse them.
const es2015 = ({ minify = false } = {}) => ({
    name: 'es2015',
    async renderChunk(code) {
        const result = await transform(code, { target: 'es2015', minify })
        return { code: result.code, map: null }
    },
})

// Everything in dist is published, so a build starts from an empty directory.
const clean = () => ({
    name: 'clean',
    buildStart() {
        rmSync(new URL('./dist', import.meta.url), { recursive: true, force: true })
    },
})

// The file names and the UMD global are part of the public interface of the package.
const output = (suffix, format, { minify } = {}) => ({
    file: `dist/${name}.${suffix}.js`,
    format,
    name,
    exports: 'named',
    globals: { vue: 'Vue' },
    banner,
    plugins: [es2015({ minify })],
})

export default {
    input: 'src/index.js',
    external: ['vue'],
    plugins: [clean(), vueSfc({ cssFileName: `${name}.css` })],
    output: [
        output('esm', 'es'),
        output('common', 'cjs'),
        output('umd', 'umd'),
        output('umd.min', 'umd', { minify: true }),
    ],
}
