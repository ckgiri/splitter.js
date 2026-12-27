export interface Options {
  /** `horizontal` puts the panels side by side, `vertical` puts them below each other. Default: `horizontal`. */
  direction?: 'horizontal' | 'vertical';
  /** First sizes in percent, one for each panel. Default: all the same. */
  sizes?: readonly number[];
  /** Smallest size in pixels, for all panels or one for each. Default: 50. */
  min?: number | readonly number[];
  /** Largest size in pixels, for all panels or one for each. Default: no limit. */
  max?: number | readonly number[];
  /** Panels that close when they are dragged below half of their smallest size. Default: false. */
  collapsible?: boolean | readonly boolean[];
  /** Pixels for each press of an arrow key. Default: 20. */
  step?: number;
  /** Name of the bars for screen readers, or a function that gets the number of the bar. Default: `Resize`. */
  label?: string | ((bar: number) => string);
  /** Remembers the sizes in localStorage under this name. */
  save?: string;
  /** Called while the user resizes, with the sizes in percent. */
  onResize?: (sizes: number[]) => void;
  /** Called after the user has resized, with the sizes in percent. */
  onEnd?: (sizes: number[]) => void;
}

export interface Splitter {
  /** The current sizes in percent. A closed panel has 0. */
  readonly sizes: number[];
  /** Sets the sizes in percent, one for each panel. 0 closes a collapsible panel. */
  setSizes(sizes: readonly number[]): void;
  /** Closes a panel. Does nothing if it is the last open one. */
  collapse(panel: number): void;
  /** Opens a closed panel with the size that it had before. */
  expand(panel: number): void;
  /** Removes the bars and all changes to the panels. */
  destroy(): void;
}

interface Drag {
  pointer: number;
  /** Position of the pointer, and size of the panel before the bar, at the start. */
  from: number;
  size: number;
  /** All sizes at the start, for Escape. */
  before: number[];
}

/** One value for each panel. */
function each<T>(value: T | readonly T[] | undefined, count: number, fallback: T, name: string): T[] {
  if (!Array.isArray(value)) return new Array<T>(count).fill((value as T | undefined) ?? fallback);
  if (value.length !== count) throw new RangeError(`${name} needs ${count} values, one for each panel`);
  return [...(value as T[])];
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

function percent(sizes: readonly number[]): number[] {
  const total = sum(sizes);
  return sizes.map((size) => Math.round((size / total) * 10000) / 100);
}

const isSizes = (value: unknown, count: number): value is number[] =>
  Array.isArray(value) &&
  value.length === count &&
  value.every((size) => Number.isFinite(size) && size >= 0) &&
  sum(value) > 0;

/** Sets inline styles and returns a function that puts the old ones back. */
function style(element: HTMLElement, styles: Record<string, string>): () => void {
  const before = Object.keys(styles).map(
    (name) => [name, element.style.getPropertyValue(name), element.style.getPropertyPriority(name)] as const,
  );
  for (const [name, value] of Object.entries(styles)) element.style.setProperty(name, value);
  return () => {
    for (const [name, value, priority] of before) {
      if (value) element.style.setProperty(name, value, priority);
      else element.style.removeProperty(name);
    }
  };
}

/** Puts a bar between the children of an element, so that the user can resize them. */
export function splitter(container: HTMLElement, options: Options = {}): Splitter {
  const { direction = 'horizontal', step = 20, label = 'Resize', save, onResize, onEnd } = options;
  const document = container.ownerDocument;
  const window = document.defaultView!;
  const horizontal = direction === 'horizontal';
  const panels = [...container.children] as HTMLElement[];
  const count = panels.length;
  if (count < 2) throw new RangeError('splitter needs an element with at least two children');
  const min = each(options.min, count, 50, 'min');
  const max = each(options.max, count, Infinity, 'max');
  const collapsible = each(options.collapsible, count, false, 'collapsible');
  const given = each<number>(options.sizes, count, 100 / count, 'sizes');
  if (!isSizes(given, count)) throw new RangeError('sizes must be positive numbers');
  const first = percent(given);

  /** Shares of the space. The browser turns them into pixels, also when the window changes its size. */
  let shares: number[] = [];
  /** Shares that closed panels had, in percent. */
  const opened: number[] = [];
  /** Puts the display value of a closed panel back. */
  const reopen: ((() => void) | undefined)[] = [];
  let drag: Drag | undefined;

  const undo = [style(container, { display: 'flex', 'flex-direction': horizontal ? 'row' : 'column' })];
  for (const [index, panel] of panels.entries()) {
    undo.push(
      style(panel, {
        flex: '1 1 0px',
        'box-sizing': 'border-box',
        [horizontal ? 'min-width' : 'min-height']: `${min[index]}px`,
        [horizontal ? 'max-width' : 'max-height']: max[index] === Infinity ? 'none' : `${max[index]}px`,
        // Otherwise the content of a small panel lies on top of the next one.
        ...(window.getComputedStyle(panel).overflow === 'visible' ? { overflow: 'auto' } : {}),
      }),
    );
  }

  /** The real sizes in pixels. Without a layout, for example in a hidden element, the shares have to do. */
  const measure = (): number[] => {
    const sizes = panels.map((panel) => {
      const box = panel.getBoundingClientRect();
      return horizontal ? box.width : box.height;
    });
    return sum(sizes) > 0 ? sizes : [...shares];
  };

  /** Smallest and largest size of the panel before a bar. The two panels at the bar share `both`. */
  const limits = (bar: number, both: number): [number, number] => [
    Math.max(min[bar]!, both - max[bar + 1]!),
    Math.min(max[bar]!, both - min[bar + 1]!),
  ];

  /** Tells screen readers where the bar is: the share of the first of its two panels. */
  const describe = (sizes: readonly number[]): void => {
    for (const [index, bar] of bars.entries()) {
      const both = sizes[index]! + sizes[index + 1]!;
      const [low, high] = limits(index, both);
      const share = (size: number): string => String(both > 0 ? Math.round((size / both) * 100) : 0);
      const now = sizes[index]!;
      bar.setAttribute('aria-valuenow', share(now));
      bar.setAttribute('aria-valuemin', share(collapsible[index] ? 0 : Math.max(0, Math.min(low, now))));
      bar.setAttribute('aria-valuemax', share(collapsible[index + 1] ? both : Math.min(both, Math.max(high, now))));
    }
  };

  const apply = (sizes: readonly number[]): void => {
    shares = [...sizes];
    const total = sum(shares);
    for (const [index, panel] of panels.entries()) {
      const closed = shares[index] === 0 && collapsible[index]!;
      if (closed && !reopen[index]) reopen[index] = style(panel, { display: 'none' });
      if (!closed) {
        reopen[index]?.();
        reopen[index] = undefined;
      }
      // With a basis of 0, the browser would add the padding of a panel to its share.
      const share = shares[index]! / total;
      panel.style.flexGrow = String(share);
      panel.style.flexShrink = String(share);
      panel.style.flexBasis = `calc((100% - ${count - 1} * var(--splitter-size, 8px)) * ${share.toFixed(8)})`;
    }
    describe(measure());
  };

  const remember = (): void => {
    if (!save) return;
    try {
      window.localStorage.setItem(save, JSON.stringify(percent(measure())));
    } catch {
      // Storage may be full or blocked. The sizes still work.
    }
  };

  const remembered = (): number[] | undefined => {
    if (!save) return;
    try {
      const sizes: unknown = JSON.parse(window.localStorage.getItem(save) ?? 'null');
      if (isSizes(sizes, count)) return sizes;
    } catch {
      // Blocked storage, or something else is stored under this name.
    }
    return undefined;
  };

  /** Notes the sizes of open panels before one of them closes. */
  const note = (sizes: readonly number[]): void => {
    for (const [index, size] of percent(sizes).entries()) if (size > 0) opened[index] = size;
  };

  /** Moves a bar so that the panel before it gets this many pixels, if the limits allow it. */
  const move = (bar: number, wanted: number, closing: boolean): void => {
    const sizes = measure();
    const both = sizes[bar]! + sizes[bar + 1]!;
    const [low, high] = limits(bar, both);
    // Keys that point to a closed panel do not open it.
    if (!closing && ((sizes[bar] === 0 && wanted <= 0) || (sizes[bar + 1] === 0 && wanted >= both))) return;
    let size = Math.max(low, Math.min(high, wanted));
    if (closing && collapsible[bar] && wanted < min[bar]! / 2) size = 0;
    else if (closing && collapsible[bar + 1] && both - wanted < min[bar + 1]! / 2) size = both;
    // Two panels in too little space: there is nothing to move.
    else if (low > high) return;
    if (size === sizes[bar]) return;
    sizes[bar] = size;
    sizes[bar + 1] = both - size;
    apply(sizes);
    onResize?.(percent(measure()));
  };

  /** The open panel that gives or takes the space: the one at the same bar, or else the nearest one. */
  const neighbor = (panel: number, sizes: readonly number[], near = panel + 1): number => {
    if (sizes[near]! > 0) return near;
    for (let far = 1; far < count; far++) {
      for (const index of [panel + far, panel - far]) if (sizes[index]! > 0) return index;
    }
    return -1;
  };

  const collapse = (panel: number, near?: number): void => {
    const sizes = measure();
    const other = neighbor(panel, sizes, near);
    if (!sizes[panel] || other < 0 || !collapsible[panel]) return;
    note(sizes);
    sizes[other]! += sizes[panel]!;
    sizes[panel] = 0;
    apply(sizes);
  };

  const expand = (panel: number, near?: number): void => {
    const sizes = measure();
    const other = neighbor(panel, sizes, near);
    if (sizes[panel] !== 0 || other < 0) return;
    const wanted = ((opened[panel] || first[panel] || 100 / count) * sum(sizes)) / 100;
    const size = Math.max(min[panel]!, Math.min(max[panel]!, wanted, sizes[other]! - min[other]!));
    sizes[panel] = size;
    sizes[other] = Math.max(1, sizes[other]! - size);
    apply(sizes);
  };

  const end = (): void => {
    remember();
    onEnd?.(percent(measure()));
  };

  const position = (event: PointerEvent): number => (horizontal ? event.clientX : event.clientY);

  /** In languages that are written from right to left, the first panel is on the right. */
  const sign = (): number => (horizontal && window.getComputedStyle(container).direction === 'rtl' ? -1 : 1);

  const bars = panels.slice(1).map((panel, index) => {
    const bar = document.createElement('div');
    bar.className = 'splitter-bar';
    bar.tabIndex = 0;
    bar.setAttribute('role', 'separator');
    bar.setAttribute('aria-orientation', horizontal ? 'vertical' : 'horizontal');
    bar.setAttribute('aria-label', typeof label === 'string' ? label : label(index));
    if (panels[index]!.id) bar.setAttribute('aria-controls', panels[index]!.id);
    style(bar, {
      flex: '0 0 var(--splitter-size, 8px)',
      background: 'var(--splitter-color, #8885)',
      cursor: horizontal ? 'col-resize' : 'row-resize',
      // A finger on the bar moves it, and does not scroll the page.
      'touch-action': 'none',
      // High contrast mode would hide the bar.
      'forced-color-adjust': 'none',
      'user-select': 'none',
      '-webkit-user-select': 'none',
    });

    bar.addEventListener('pointerdown', (event) => {
      if (drag || event.button !== 0) return;
      const before = measure();
      note(before);
      drag = { pointer: event.pointerId, from: position(event), size: before[index]!, before };
      try {
        // Events keep coming when the pointer is faster than the bar, or above an iframe.
        bar.setPointerCapture(event.pointerId);
      } catch {
        // Events made by tests have no real pointer.
      }
    });
    bar.addEventListener('pointermove', (event) => {
      if (drag?.pointer !== event.pointerId) return;
      move(index, drag.size + (position(event) - drag.from) * sign(), true);
    });
    const stop = (event: PointerEvent): void => {
      if (drag?.pointer !== event.pointerId) return;
      const { before } = drag;
      drag = undefined;
      if (measure().some((size, at) => size !== before[at])) end();
    };
    bar.addEventListener('pointerup', stop);
    bar.addEventListener('pointercancel', stop);
    bar.addEventListener('lostpointercapture', stop);

    bar.addEventListener('dblclick', () => {
      apply(first);
      onResize?.(percent(measure()));
      end();
    });

    // The window may have changed since the last time.
    bar.addEventListener('focus', () => describe(measure()));

    bar.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const [back, forward] = horizontal ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
      const sizes = measure();
      const size = sizes[index]!;
      if (drag) {
        if (event.key !== 'Escape') return;
        apply(drag.before);
        drag = undefined;
        onResize?.(percent(measure()));
      } else if (event.key === back) move(index, size - step * sign(), false);
      else if (event.key === forward) move(index, size + step * sign(), false);
      else if (event.key === 'Home') move(index, 0, false);
      else if (event.key === 'End') move(index, Infinity, false);
      else if (event.key === 'Enter' && (collapsible[index] || collapsible[index + 1])) {
        const second = collapsible[index + 1] && (sizes[index + 1] === 0 || !collapsible[index]);
        const [target, near] = second ? [index + 1, index] : [index, index + 1];
        if (sizes[target]) collapse(target, near);
        else expand(target, near);
        onResize?.(percent(measure()));
      } else return;
      event.preventDefault();
      if (event.key !== 'Escape' && measure().some((now, at) => now !== sizes[at])) end();
    });

    container.insertBefore(bar, panel);
    return bar;
  });

  apply(remembered() ?? first);

  return {
    get sizes() {
      return percent(measure());
    },
    setSizes: (sizes) => {
      if (!isSizes(sizes, count)) throw new RangeError(`setSizes needs ${count} positive numbers, one for each panel`);
      note(measure());
      apply(percent(sizes));
      remember();
    },
    collapse: (panel) => {
      collapse(panel);
      remember();
    },
    expand: (panel) => {
      expand(panel);
      remember();
    },
    destroy: () => {
      drag = undefined;
      for (const bar of bars) bar.remove();
      for (const restore of reopen) restore?.();
      for (const restore of undo) restore();
    },
  };
}
