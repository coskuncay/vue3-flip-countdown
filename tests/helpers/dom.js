'use strict'

const { JSDOM } = require('jsdom')

// Gives the process a browser page. It has to exist before Vue and the component are
// loaded, because both look for `document` when their modules are evaluated.
function installDom() {
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>')
    const names = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'Text', 'Comment', 'Event']
    for (const name of names) {
        Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true, writable: true })
    }
    return dom
}

// The markup inside an element, written the same way whatever the Vue version: attributes
// in alphabetical order, no empty style attribute, the random part of the card ids removed.
function html(el) {
    return [...el.childNodes].map(serialize).join('')
}

function serialize(node) {
    if (node.nodeType === 3) {
        return node.textContent
    }
    if (node.nodeType === 8) {
        return `<!--${node.textContent}-->`
    }
    const tag = node.tagName.toLowerCase()
    const attributes = [...node.attributes]
        .filter(({ name, value }) => !(name === 'style' && value === ''))
        .map(({ name, value }) => ` ${name}="${name === 'id' ? value.replace(/(flip-card-[a-z]+)-.*/, '$1-ID') : value}"`)
        .sort()
    return `<${tag}${attributes.join('')}>${html(node)}</${tag}>`
}

module.exports = { installDom, html }
