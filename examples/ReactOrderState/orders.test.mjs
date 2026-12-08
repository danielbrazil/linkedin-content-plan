import test, { after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { act, createElement as h, StrictMode } from "react";
import { OrderEditor, OrderList, Quantity, StockStatus } from "./orders.mjs";

const dom = new JSDOM("<!doctype html><div id='root'></div>");
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import("react-dom/client");
const container = document.querySelector("#root");
let root;
async function render(element) {
  root ??= createRoot(container);
  await act(() => root.render(element));
}
async function click(label) {
  const button = [...container.querySelectorAll("button")].find(node => node.textContent === label);
  assert.ok(button, label);
  await act(() => button.click());
}
afterEach(async () => {
  if (root) await act(() => root.unmount());
  root = undefined;
});
after(() => dom.window.close());

for (const keyByPosition of [true, false]) {
  test(`typed note ${keyByPosition ? "follows position" : "stays with order"} on reorder`, async () => {
    await render(h(OrderList, { orders: [{ id: 106 }, { id: 105 }], keyByPosition }));
    const first = container.querySelector("input");
    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    await act(() => {
      nativeSetter.call(first, "Gift");
      first.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    await click("Reverse orders");
    const notes = Object.fromEntries([...container.querySelectorAll("input")]
      .map(input => [input.parentElement.textContent, input.value]));
    assert.deepEqual(notes, {
      "Note for 105": keyByPosition ? "Gift" : "",
      "Note for 106": keyByPosition ? "" : "Gift"
    });
  });
}

for (const useSnapshot of [true, false]) {
  test(`three queued ${useSnapshot ? "replacement" : "functional"} updates compose correctly`, async () => {
    await render(h(Quantity, { useSnapshot }));
    await click("Add three");
    assert.equal(container.querySelector("output").textContent, useSnapshot ? "2" : "4");
  });
}

test("Strict Mode probes the subscription; changing orders removes the old listener", async () => {
  const active = new Map();
  const events = [];
  function subscribe(id, listener) {
    assert.equal(active.has(id), false, "Duplicate subscription");
    events.push(`setup:${id}`);
    active.set(id, listener);
    return () => {
      events.push(`cleanup:${id}`);
      active.delete(id);
    };
  }
  const view = orderId => h(StrictMode, null, h(StockStatus, { orderId, subscribe }));
  await render(view(106));
  assert.deepEqual(events, ["setup:106", "cleanup:106", "setup:106"]);
  await act(() => active.get(106)("In stock"));
  assert.equal(container.querySelector("output").textContent, "In stock");
  await render(view(105));
  assert.deepEqual([...active.keys()], [105]);
  assert.deepEqual(events.slice(-2), ["cleanup:106", "setup:105"]);
  assert.equal(container.querySelector("output").textContent, "Waiting for stock");
  await act(() => active.get(105)("Backorder"));
  assert.equal(container.querySelector("output").textContent, "Backorder");
  await act(() => root.unmount());
  root = undefined;
  assert.equal(active.size, 0);
});

test("selecting a new order resets quantity, updates derived total, and the ref can focus the note", async () => {
  await render(h(OrderEditor));
  await click("Add one");
  assert.deepEqual([...container.querySelectorAll("output")].map(node => node.textContent),
    ["Order 106: 2", "1000 cents"]);
  await click("Select 105");
  assert.deepEqual([...container.querySelectorAll("output")].map(node => node.textContent),
    ["Order 105: 1", "500 cents"]);
  await click("Focus note");
  assert.equal(document.activeElement, container.querySelector("input"));
});
