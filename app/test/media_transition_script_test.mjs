import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../assets/screensaver/screensaver.js', import.meta.url), 'utf8');
const transitions = source.slice(
  source.indexOf('const TRANSITION ='),
  source.indexOf('/* ── Fill the screen'),
);

// A CSS transition needs a style to start from. The hand-off appends the
// new element and adds 'in' on the next frame, and a frame's callbacks run
// before its style pass, so the entry style has to be resolved in between.
function harness(mediaTransition) {
  const order = [], frames = [];
  const element = () => {
    const classes = new Set();
    return {
      classes,
      previousElementSibling: null,
      style: { setProperty() {} },
      querySelector() { return null; },
      classList: {
        add(name) { classes.add(name); order.push('class:' + name); },
      },
      get offsetWidth() { order.push('style'); return 0; },
    };
  };
  const context = vm.createContext({
    CFG: { mediaTransition },
    content: { appendChild() { order.push('append'); } },
    requestAnimationFrame(callback) { order.push('frame'); frames.push(callback); },
    setTimeout() {},
    Math,
  });
  vm.runInContext(transitions, context);
  return { context, order, frames, element };
}

for (const transition of ['fade', 'slide', 'zoom', 'kenburns']) {
  test(`${transition} resolves the entry style before 'in' is added`, () => {
    const { context: c, order, frames, element } = harness(transition);
    const el = element();
    c.showElement(el, { still: true, holdMs: 10000 });
    const append = order.indexOf('append');
    const style = order.indexOf('style');
    const frame = order.indexOf('frame');
    assert.ok(append >= 0 && style > append, 'style is read after the append');
    assert.ok(frame > style, 'and before the frame that adds in');
    assert.equal(el.classes.has('in'), false);
    frames.forEach((callback) => callback());
    assert.equal(el.classes.has('in'), true);
  });
}

test('none cuts without waiting for a frame', () => {
  const { context: c, order, element } = harness('none');
  const el = element();
  c.showElement(el);
  assert.equal(el.classes.has('cut'), true);
  assert.equal(order.includes('frame'), false);
});
