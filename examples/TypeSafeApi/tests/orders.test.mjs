import test from "node:test";
import assert from "node:assert/strict";
import { describeState, fetchValidated, loadOrder, parseOrder } from "../dist/orders.js";

test("valid data becomes a clean order with unknown extra fields removed", () => {
  assert.deepEqual(parseOrder({ id: 106, totalCents: 2000, internalNotes: "not exposed" }),
    { id: 106, totalCents: 2000 });
});

test("missing, null, and string notes retain their distinct meanings", () => {
  assert.equal(Object.hasOwn(parseOrder({ id: 106, totalCents: 0 }), "note"), false);
  for (const note of [null, "", "Leave at reception"]) {
    assert.deepEqual(parseOrder({ id: 106, totalCents: 0, note }),
      { id: 106, totalCents: 0, note });
  }
});

test("null, arrays, primitives, and missing required fields fail at the boundary", () => {
  for (const value of [null, [], "order", 106, {}, { id: 106 }]) {
    assert.throws(() => parseOrder(value), TypeError);
  }
});

test("numeric strings, negatives, fractions, and unsafe numbers are not silently coerced", () => {
  for (const totalCents of ["2000", -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => parseOrder({ id: 106, totalCents }), /Order.totalCents/);
  }
  for (const id of ["106", 0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => parseOrder({ id, totalCents: 2000 }), /Order.id/);
  }
});

test("a present optional note must be a string or null, never undefined or a number", () => {
  for (const note of [undefined, 1, {}, []]) {
    assert.throws(() => parseOrder({ id: 106, totalCents: 2000, note }), /Order.note/);
  }
});

test("a validated request passes its URL and returns the parser's output", async () => {
  const result = await fetchValidated("https://example.invalid/orders/106", parseOrder, async url => {
    assert.equal(url, "https://example.invalid/orders/106");
    return Response.json({ id: 106, totalCents: 2000 });
  });
  assert.deepEqual(result, { id: 106, totalCents: 2000 });
});

test("the generic client uses the supplied parser rather than asserting a desired type", async () => {
  const name = await fetchValidated("unused", value => {
    if (typeof value !== "string") throw new TypeError("Expected text");
    return value.toUpperCase();
  }, async () => Response.json("Ana"));
  assert.equal(name, "ANA");
});

test("HTTP failure and malformed JSON reject instead of producing successful data", async () => {
  await assert.rejects(fetchValidated("unused", parseOrder,
    async () => new Response("Unavailable", { status: 503 })), /HTTP 503/);
  await assert.rejects(fetchValidated("unused", parseOrder,
    async () => new Response("{")), SyntaxError);
});

test("a successful load emits loading then success and renders the validated total", async () => {
  const states = [];
  await loadOrder("unused", state => states.push(state),
    async () => Response.json({ id: 106, totalCents: 2000 }));
  assert.deepEqual(states.map(s => s.status), ["loading", "success"]);
  assert.equal(describeState(states.at(-1)), "Order 106: 2000 cents");
});

test("the tempting numeric-string response produces an explicit error, not success", async () => {
  const states = [];
  await loadOrder("unused", state => states.push(state),
    async () => Response.json({ id: 106, totalCents: "2000" }));
  assert.deepEqual(states.map(s => s.status), ["loading", "error"]);
  assert.match(describeState(states.at(-1)), /Order.totalCents/);
});

test("network, HTTP, and parse failures all become visible error states", async () => {
  for (const fetchImpl of [
    async () => { throw new Error("Offline"); },
    async () => new Response("Unavailable", { status: 503 }),
    async () => new Response("{")
  ]) {
    const states = [];
    await loadOrder("unused", state => states.push(state), fetchImpl);
    assert.deepEqual(states.map(s => s.status), ["loading", "error"]);
    assert.match(describeState(states.at(-1)), /^Could not load order: .+/);
  }
});

test("renderer failures propagate rather than being mislabeled as request failures", async () => {
  await assert.rejects(loadOrder("unused", state => {
    if (state.status === "success") throw new Error("Renderer failed");
  }, async () => Response.json({ id: 106, totalCents: 2000 })), /Renderer failed/);
});
