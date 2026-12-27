# Changelog

## 1.0.0 (2026-12-27)

First release.

- `splitter(element)` puts a bar between the children of an element, so that the user can resize them.
- Works with mouse, touch, pen and keyboard, and tells screen readers the position of each bar.
- Smallest and largest sizes in pixels, which also hold when the window changes its size.
- `collapsible` panels close when they are dragged small enough, or with Enter.
- `save` remembers the sizes. A double click on a bar puts the first sizes back.
- Supports nested splitters, iframes inside panels, and languages that are written from right to left.
