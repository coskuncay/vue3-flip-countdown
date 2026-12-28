// Adds the component's stylesheet to the page, like 0.1.x did when the module was loaded.
// Without a document (server-side rendering) there is nothing to do.
export default function injectStyle(css) {
    if (typeof document === 'undefined') {
        return;
    }
    const head = document.head || document.getElementsByTagName('head')[0];
    if (!head) {
        return;
    }
    const style = document.createElement('style');
    style.type = 'text/css';
    style.setAttribute('data-vue3-flip-countdown', '');
    style.appendChild(document.createTextNode(css));
    head.appendChild(style);
}
