import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { Window } from 'happy-dom';
import { splitter } from '../dist/index.js';

let window;
let document;
let box;
let splits;
let log;
/** Pixels for the panels, without the bars. */
let space;

/** The layout that a browser does: shares of the space, within the limits of each panel. */
function layout() {
  const panels = [...box.children].filter((child) => child.className !== 'splitter-bar');
  const parts = panels.map(({ style }) => {
    const open = style.display !== 'none';
    const number = (name, fallback) => parseFloat(style.getPropertyValue(name)) || fallback;
    return {
      share: open ? Number(style.flexGrow) : 0,
      min: open ? number('min-width', number('min-height', 0)) : 0,
      max: open ? number('max-width', number('max-height', Infinity)) : 0,
    };
  });
  for (;;) {
    const free = parts.filter((part) => part.size === undefined);
    const left = space - parts.reduce((total, part) => total + (part.size ?? 0), 0);
    const shares = free.reduce((total, part) => total + part.share, 0);
    const sizes = free.map(({ share }) => (shares ? (left * share) / shares : 0));
    const wrong = free.map((part, i) => Math.max(part.min, Math.min(part.max, sizes[i])) - sizes[i]);
    const total = wrong.reduce((all, one) => all + one, 0);
    if (!free.length || wrong.every((one) => one === 0)) {
      free.forEach((part, i) => (part.size = sizes[i]));
      return new Map(panels.map((panel, i) => [panel, parts[i].size]));
    }
    free.forEach((part, i) => {
      if (total > 0 ? wrong[i] > 0 : total < 0 ? wrong[i] < 0 : wrong[i]) part.size = sizes[i] + wrong[i];
    });
  }
}

beforeEach(() => {
  window = new Window({ url: 'https://example.com' });
  document = window.document;
  document.body.innerHTML = '<main><div id="a">A</div><div>B</div><div>C</div></main>';
  box = document.querySelector('main');
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    const size = (this.parentElement === box && layout().get(this)) || 0;
    return { width: size, height: size };
  };
  splits = [];
  log = [];
  space = 1000;
});

afterEach(() => splits.forEach((split) => split.destroy()));

function make(options = {}, count = 2) {
  while (box.children.length > count) box.lastElementChild.remove();
  const split = splitter(box, {
    onResize: (sizes) => log.push(`resize ${sizes}`),
    onEnd: (sizes) => log.push(`end ${sizes}`),
    ...options,
  });
  splits.push(split);
  return split;
}

const bars = () => [...box.querySelectorAll('.splitter-bar')];

function send(type, at, { bar = 0, ...rest } = {}) {
  const event = new window.PointerEvent(type, { bubbles: true, pointerId: 1, clientX: at, clientY: at, ...rest });
  bars()[bar].dispatchEvent(event);
}

function drag(from, to, more) {
  send('pointerdown', from, more);
  send('pointermove', to, more);
  send('pointerup', to, more);
}

function key(name, { bar = 0, ...rest } = {}) {
  const event = new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...rest });
  bars()[bar].dispatchEvent(event);
  return event.defaultPrevented;
}

const values = (bar = 0) =>
  ['valuemin', 'valuenow', 'valuemax'].map((name) => bars()[bar].getAttribute(`aria-${name}`));

test('puts bars between the panels', () => {
  make({}, 3);
  assert.deepEqual(
    [...box.children].map((child) => child.className || child.textContent),
    ['A', 'splitter-bar', 'B', 'splitter-bar', 'C'],
  );
  assert.equal(box.style.flexDirection, 'row');
});

test('dragging resizes the two panels at the bar', () => {
  const split = make({ sizes: [20, 30, 50] }, 3);
  drag(200, 300);
  assert.deepEqual(split.sizes, [30, 20, 50]);
  drag(500, 400, { bar: 1 });
  assert.deepEqual(split.sizes, [30, 10, 60]);
  assert.deepEqual(log, ['resize 30,20,50', 'end 30,20,50', 'resize 30,10,60', 'end 30,10,60']);
});

test('a press without a move changes nothing', () => {
  make();
  drag(500, 500);
  assert.deepEqual(log, []);
});

test('vertical', () => {
  const split = make({ direction: 'vertical' });
  assert.equal(box.style.flexDirection, 'column');
  assert.equal(bars()[0].getAttribute('aria-orientation'), 'horizontal');
  drag(500, 700);
  assert.deepEqual(split.sizes, [70, 30]);
  assert.equal(key('ArrowRight'), false);
  assert.equal(key('ArrowUp'), true);
  assert.deepEqual(split.sizes, [68, 32]);
});

test('sizes stay within the limits', () => {
  const split = make({ min: [100, 200], max: [600, Infinity] });
  drag(500, 0);
  assert.deepEqual(split.sizes, [10, 90]);
  drag(100, 900);
  assert.deepEqual(split.sizes, [60, 40]);
});

test('the limits also hold when the space changes', () => {
  const split = make({ sizes: [10, 90], min: 100 });
  space = 400;
  assert.deepEqual(split.sizes, [25, 75]);
  space = 1000;
  assert.deepEqual(split.sizes, [10, 90]);
});

test('nothing moves when there is too little space', () => {
  const split = make({ min: 300 });
  space = 500;
  const before = split.sizes;
  drag(250, 100);
  assert.deepEqual(split.sizes, before);
  assert.deepEqual(log, []);
});

test('keys', () => {
  const split = make({ step: 50 });
  key('ArrowRight');
  assert.deepEqual(split.sizes, [55, 45]);
  key('ArrowLeft');
  key('ArrowLeft');
  assert.deepEqual(split.sizes, [45, 55]);
  key('Home');
  assert.deepEqual(split.sizes, [5, 95]);
  key('End');
  assert.deepEqual(split.sizes, [95, 5]);
  assert.equal(log.length, 10);
  assert.equal(key('End'), true);
  assert.equal(log.length, 10);
  for (const name of ['a', 'Enter', 'Escape', 'ArrowUp']) assert.equal(key(name), false);
  assert.equal(key('ArrowLeft', { altKey: true }), false);
});

test('right to left: dragging and arrows are mirrored', () => {
  box.style.direction = 'rtl';
  const split = make();
  drag(500, 400);
  assert.deepEqual(split.sizes, [60, 40]);
  key('ArrowRight');
  assert.deepEqual(split.sizes, [58, 42]);
});

test('Escape during a drag puts the sizes back', () => {
  const split = make();
  send('pointerdown', 500);
  assert.equal(key('ArrowLeft'), false);
  send('pointermove', 700);
  assert.equal(key('Escape'), true);
  assert.deepEqual(split.sizes, [50, 50]);
  send('pointermove', 800);
  send('pointerup', 800);
  assert.deepEqual(split.sizes, [50, 50]);
  assert.deepEqual(log, ['resize 70,30', 'resize 50,50']);
});

test('a panel closes below half of its smallest size and opens again', () => {
  const split = make({ min: 100, collapsible: [true, false], sizes: [30, 70] });
  send('pointerdown', 300);
  send('pointermove', 60);
  assert.deepEqual(split.sizes, [10, 90]);
  send('pointermove', 40);
  assert.deepEqual(split.sizes, [0, 100]);
  assert.equal(box.firstElementChild.style.display, 'none');
  send('pointermove', 60);
  assert.deepEqual(split.sizes, [10, 90]);
  assert.equal(box.firstElementChild.style.display, '');
  send('pointermove', 0);
  send('pointerup', 0);
  assert.deepEqual(split.sizes, [0, 100]);
  drag(0, 1000);
  assert.deepEqual(split.sizes, [90, 10]);
});

test('Enter closes and opens with the size from before', () => {
  const split = make({ collapsible: true, sizes: [30, 70] });
  key('Enter');
  assert.deepEqual(split.sizes, [0, 100]);
  for (const name of ['ArrowLeft', 'Home']) key(name);
  assert.deepEqual(split.sizes, [0, 100]);
  key('Enter');
  assert.deepEqual(split.sizes, [30, 70]);
  key('Enter');
  key('ArrowRight');
  assert.deepEqual(split.sizes, [5, 95]);
});

test('the panel after the bar can close too', () => {
  const split = make({ collapsible: [false, true, false], sizes: [20, 30, 50] }, 3);
  key('Enter');
  assert.deepEqual(split.sizes, [50, 0, 50]);
  key('End');
  assert.deepEqual(split.sizes, [50, 0, 50]);
  key('Enter');
  assert.deepEqual(split.sizes, [20, 30, 50]);
  drag(200, 490);
  assert.deepEqual(split.sizes, [50, 0, 50]);
});

test('with both panels collapsible, Enter opens the closed one', () => {
  const split = make({ collapsible: true });
  drag(500, 990);
  assert.deepEqual(split.sizes, [100, 0]);
  key('Enter');
  assert.deepEqual(split.sizes, [50, 50]);
});

test('collapse, expand and setSizes', () => {
  const split = make({ collapsible: [true, true, false], sizes: [20, 30, 50] }, 3);
  split.expand(0);
  split.collapse(2);
  assert.deepEqual(split.sizes, [20, 30, 50]);
  split.collapse(0);
  split.collapse(1);
  split.collapse(1);
  assert.deepEqual(split.sizes, [0, 0, 100]);
  split.expand(1);
  assert.deepEqual(split.sizes, [0, 50, 50]);
  split.expand(0);
  assert.deepEqual(split.sizes, [20, 30, 50]);
  split.setSizes([0, 1, 1]);
  assert.deepEqual(split.sizes, [0, 50, 50]);
  split.setSizes([0.1, 0.1, 0.2]);
  assert.deepEqual(split.sizes, [25, 25, 50]);
  assert.deepEqual(log, []);
});

test('the last open panel cannot close', () => {
  const split = make({ collapsible: true });
  split.collapse(0);
  split.collapse(1);
  assert.deepEqual(split.sizes, [0, 100]);
});

test('a panel that starts closed opens with an equal share', () => {
  const split = make({ collapsible: true, sizes: [0, 100] });
  split.expand(0);
  assert.deepEqual(split.sizes, [50, 50]);
});

test('a double click puts the first sizes back', () => {
  const split = make({ sizes: [30, 70] });
  drag(300, 600);
  bars()[0].dispatchEvent(new window.MouseEvent('dblclick'));
  assert.deepEqual(split.sizes, [30, 70]);
  assert.equal(log.at(-1), 'end 30,70');
});

test('the sizes are remembered', () => {
  const options = { save: 'panels', collapsible: true };
  const first = make(options);
  drag(500, 700);
  assert.equal(window.localStorage.getItem('panels'), '[70,30]');
  first.destroy();
  const second = make(options);
  assert.deepEqual(second.sizes, [70, 30]);
  second.collapse(0);
  second.destroy();
  assert.deepEqual(make(options).sizes, [0, 100]);
});

test('unusable stored values are ignored', () => {
  for (const value of ['no json', '[1]', '[1,"2"]', '[0,0]', '[-5,105]', '{}', '[null,1]']) {
    window.localStorage.setItem('panels', value);
    const split = make({ save: 'panels' });
    assert.deepEqual(split.sizes, [50, 50], value);
    split.destroy();
  }
});

test('works without storage', () => {
  Object.defineProperty(window, 'localStorage', {
    get() {
      throw new Error('blocked');
    },
  });
  const split = make({ save: 'panels' });
  drag(500, 700);
  assert.deepEqual(split.sizes, [70, 30]);
});

test('what screen readers get', () => {
  make({ min: 100, collapsible: [false, false, true], label: (bar) => `Bar ${bar + 1}` }, 3);
  const [first, second] = bars();
  assert.equal(first.getAttribute('role'), 'separator');
  assert.equal(first.getAttribute('aria-orientation'), 'vertical');
  assert.equal(first.getAttribute('aria-controls'), 'a');
  assert.equal(second.hasAttribute('aria-controls'), false);
  assert.equal(second.getAttribute('aria-label'), 'Bar 2');
  assert.equal(first.tabIndex, 0);
  assert.deepEqual(values(), ['15', '50', '85']);
  assert.deepEqual(values(1), ['15', '50', '100']);
  space = 300;
  first.dispatchEvent(new window.Event('focus'));
  assert.deepEqual(values(), ['50', '50', '50']);
});

test('only the main button and the first pointer count', () => {
  const split = make();
  drag(500, 700, { button: 2 });
  assert.deepEqual(split.sizes, [50, 50]);
  send('pointerdown', 500);
  drag(500, 900, { pointerId: 2 });
  assert.deepEqual(split.sizes, [50, 50]);
  send('pointermove', 600);
  send('pointercancel', 600);
  assert.deepEqual(split.sizes, [60, 40]);
});

test('works in a hidden element', () => {
  window.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 0, height: 0 });
  const split = make({ sizes: [30, 70] });
  assert.deepEqual(split.sizes, [30, 70]);
});

test('destroy puts everything back', () => {
  const panel = box.firstElementChild;
  panel.setAttribute('style', 'min-width: 10px !important; color: red;');
  box.style.display = 'grid';
  const split = make({ collapsible: true });
  split.collapse(0);
  split.destroy();
  assert.equal(bars().length, 0);
  assert.equal(panel.style.getPropertyValue('min-width'), '10px');
  assert.equal(panel.style.getPropertyPriority('min-width'), 'important');
  assert.equal(panel.style.length, 2);
  assert.equal(box.style.display, 'grid');
  assert.equal(box.style.flexDirection, '');
});

test('wrong input is refused before anything changes', () => {
  assert.throws(() => splitter(document.querySelector('#a')), /two children/);
  assert.throws(() => make({ sizes: [50, 50] }, 3), /sizes needs 3 values/);
  assert.throws(() => make({ min: [1] }), /min needs 2 values/);
  assert.throws(() => make({ sizes: [NaN, 1] }), /positive/);
  assert.equal(bars().length, 0);
  assert.equal(box.style.display, '');
  assert.throws(() => make().setSizes([1]), /2 positive numbers/);
});

test('the package loads without a page', () => {
  assert.equal(typeof globalThis.window, 'undefined');
  assert.equal(typeof splitter, 'function');
});
