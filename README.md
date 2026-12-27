<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ckgiri/splitter.js/main/assets/logo-dark.svg">
  <img src="https://raw.githubusercontent.com/ckgiri/splitter.js/main/assets/logo.svg" alt="splitter.js logo" width="96" height="96">
</picture>

# splitter.js

### Resizable split panels for any website

Mouse, touch and keyboard. Panels can close and remember their size.<br>
Any framework, zero dependencies, 2.5 kB.

[![npm version](https://img.shields.io/npm/v/splitter.js?color=cb3837&logo=npm)](https://www.npmjs.com/package/splitter.js)
[![CI](https://github.com/ckgiri/splitter.js/actions/workflows/ci.yml/badge.svg)](https://github.com/ckgiri/splitter.js/actions/workflows/ci.yml)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**[Try the demo](https://ckgiri.github.io/splitter.js/)** · [Quick start](#-quick-start) · [Options](#-options) · [Styling](#-styling) · [Frameworks](#-frameworks) · [FAQ](#-faq)

</div>

---

## 🚀 Quick start

```sh
npm install splitter.js
```

```html
<div id="panels" style="height: 400px">
  <nav>Files</nav>
  <main>Editor</main>
</div>
```

```js
import { splitter } from 'splitter.js';

splitter(document.querySelector('#panels'), { sizes: [30, 70] });
```

Every child of the element becomes a panel, with a bar between each two. No CSS file is needed.

Without a bundler:

```html
<script type="module">
  import { splitter } from 'https://cdn.jsdelivr.net/npm/splitter.js@1/dist/index.js';
  splitter(document.querySelector('#panels'));
</script>
```

## 🔎 Details it takes care of

- **Window size:** the panels keep their shares when the window changes, and also their smallest and largest sizes.
- **Keyboard:** arrow keys move a bar, Home and End move it to its limits, and Enter closes or opens a panel.
- **Screen readers:** each bar is a [window splitter](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/) with a name and a position.
- **Iframes:** dragging goes on when the pointer is above an iframe.
- **Going back:** Escape during a drag undoes it, and a double click puts the first sizes back.
- **Nesting:** a panel can be a splitter itself.
- **Right to left:** dragging and arrow keys follow the direction of the page.

## ⚙️ Options

`splitter(element, options)`

| Option        | Default        | Meaning                                                                            |
| ------------- | -------------- | ---------------------------------------------------------------------------------- |
| `direction`   | `'horizontal'` | `'horizontal'` puts the panels side by side, `'vertical'` below each other         |
| `sizes`       | all the same   | First sizes in percent, one for each panel                                         |
| `min`         | `50`           | Smallest size in pixels, for all panels or a list with one for each                |
| `max`         | no limit       | Largest size in pixels, for all panels or a list with one for each                 |
| `collapsible` | `false`        | Panels that close when they are dragged below half of `min`. `true`, or a list     |
| `step`        | `20`           | Pixels for each press of an arrow key                                              |
| `label`       | `'Resize'`     | Name of the bars for screen readers, or a function that gets the number of the bar |
| `save`        |                | Remembers the sizes in `localStorage` under this name                              |
| `onResize`    |                | Called while the user resizes, with the sizes in percent                           |
| `onEnd`       |                | Called after the user has resized, with the sizes in percent                       |

It returns an object:

| Name              | Meaning                                                      |
| ----------------- | ------------------------------------------------------------ |
| `sizes`           | The current sizes in percent. A closed panel has `0`         |
| `setSizes(sizes)` | Sets the sizes in percent. `0` closes a collapsible panel    |
| `collapse(panel)` | Closes a collapsible panel. The first one has the number `0` |
| `expand(panel)`   | Opens it again with the size it had before                   |
| `destroy()`       | Removes the bars and puts all styles back                    |

`onResize` and `onEnd` are called only for changes by the user, not for `setSizes`, `collapse` and `expand`.

## 🎨 Styling

```css
#panels {
  --splitter-size: 6px;
  --splitter-color: #ddd;
}

.splitter-bar:hover,
.splitter-bar:focus-visible {
  --splitter-color: dodgerblue;
}
```

On touch screens a wider bar is easier to hit. 24 pixels are the size that [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) asks for.

## 🧩 Frameworks

Create the splitter when the panels are on the page, and destroy it when they go. If you add or remove a panel, create it again.

### React

```jsx
useEffect(() => {
  const split = splitter(ref.current, { save: 'editor' });
  return () => split.destroy();
}, []);
```

### Vue

```js
let split;
onMounted(() => (split = splitter(panels.value, { save: 'editor' })));
onBeforeUnmount(() => split.destroy());
```

### Svelte

```svelte
<div {@attach (node) => splitter(node, { save: 'editor' }).destroy}>…</div>
```

## ❓ FAQ

<details>
<summary><b>Why does nothing show with <code>vertical</code>?</b></summary>

The element needs a height, for example `height: 100vh`. Otherwise there is no space to share.

</details>

<details>
<summary><b>What happens to the content of a closed panel?</b></summary>

It stays in the page with `display: none`, so the keyboard and screen readers skip it. Text in its form fields is kept.

</details>

<details>
<summary><b>How do I tell an editor, chart or map in a panel about the new size?</b></summary>

Most of them notice it on their own. For others use a [`ResizeObserver`](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver) on the panel, which also covers changes of the window.

</details>

<details>
<summary><b>Is the CSS property <code>resize</code> enough?</b></summary>

For a single box, often yes. It has only a small handle in the corner, it does not work with the keyboard, and other elements do not share the space.

</details>

<details>
<summary><b>Can I use it with server rendering?</b></summary>

Yes. The import does nothing on its own. Call `splitter` only in the browser.

</details>

<details>
<summary><b>Which browsers does it support?</b></summary>

Chrome and Edge 92, Firefox 90, Safari 15.4 and newer.

</details>

## 🤝 Contributing

Layouts that break are the most useful reports. See [CONTRIBUTING.md](CONTRIBUTING.md).

## 💖 Sponsors

splitter.js is free and MIT-licensed. If it helps you, please consider [sponsoring](https://github.com/sponsors/ckgiri).

## 📄 License

[MIT](LICENSE)
