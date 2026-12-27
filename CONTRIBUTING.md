# Contributing to splitter.js

Thanks for helping. Small, focused pull requests are the easiest to review.

## Good first contributions

- **A panel that gets the wrong size, or a layout that breaks.** Reduce it to the smallest HTML that shows the problem, add the case to [test/splitter.test.js](test/splitter.test.js), then fix it.

## How it works

Everything is in [src/index.ts](src/index.ts). The sizes are `flex-basis` values, and the limits are `min-width` and `max-width` values. The browser does the layout, so nothing has to run when the window changes its size.

The package must load without a page, for server rendering.

## Setup

```sh
git clone https://github.com/ckgiri/splitter.js.git
cd splitter.js
npm install
npm test
```

Node 22 or newer is recommended for development.

## Checks

`npm run check` runs lint, formatting, types, tests with coverage, and package checks. Run `npm run format` to fix formatting.

The tests send made-up events. After changes to event handling, also try mouse, touch and keyboard in a real browser.

## Releasing

1. Update the version in `package.json` and add a section to `CHANGELOG.md`.
2. Commit, then push a tag such as `v1.0.1`. The release workflow publishes to npm and creates the GitHub release.
