import test from "node:test";
import assert from "node:assert/strict";
import { createLatestSearch, debounce, eventLoopTrace, fetchProducts, throttleLeading } from "./search.mjs";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function searchHarness() {
  const calls = [];
  const states = [];
  const search = createLatestSearch((query, { signal }) => {
    const result = deferred();
    calls.push({ query, signal, ...result });
    return result.promise;
  }, state => states.push(state));
  return { calls, states, search };
}

test("debounce retains only the final call, its receiver, and arguments; cancel prevents it", () => {
  let id = 0;
  const pending = new Map();
  const timers = {
    setTimeout(callback) { pending.set(++id, callback); return id; },
    clearTimeout(key) { pending.delete(key); }
  };
  const calls = [];
  const owner = { label: "Ana", run: debounce(function (value) {
    calls.push([this.label, value]);
  }, 250, timers) };
  owner.run("c");
  owner.run("co");
  assert.equal(pending.size, 1);
  for (const callback of pending.values()) callback();
  assert.deepEqual(calls, [["Ana", "co"]]);
  owner.run("coffee");
  owner.run.cancel();
  assert.equal(pending.size, 0);
});

test("leading-only throttle drops intermediate events and permits the next interval", () => {
  let time = 0;
  const calls = [];
  const run = throttleLeading(value => calls.push(value), 100, () => time);
  run("first");
  time = 50;
  run("dropped");
  time = 100;
  run("next");
  assert.deepEqual(calls, ["first", "next"]);
});

test("newer results win even if an old request ignores abort", async () => {
  const { calls, states, search } = searchHarness();
  const old = search.run("c");
  const recent = search.run("co");
  assert.equal(calls[0].signal.aborted, true);
  calls[1].resolve([{ id: 1, name: "Coffee" }]);
  await recent;
  calls[0].resolve([{ id: 99, name: "Old" }]);
  await old;
  assert.deepEqual(states.filter(s => s.status === "success").map(s => s.query), ["co"]);
});

test("invalidate blocks an old success during the debounce waiting period", async () => {
  const { calls, states, search } = searchHarness();
  const old = search.run("c");
  search.invalidate();
  calls[0].resolve([]);
  await old;
  assert.deepEqual(states.map(s => s.status), ["loading"]);
});

test("an obsolete failure does not replace newer results", async () => {
  const { calls, states, search } = searchHarness();
  const old = search.run("c");
  const recent = search.run("co");
  calls[1].resolve([]);
  await recent;
  calls[0].reject(new Error("Old failure"));
  await old;
  assert.deepEqual(states.map(s => s.status), ["loading", "loading", "success"]);
});

test("a current failure is surfaced as an error state, not an empty success", async () => {
  const { calls, states, search } = searchHarness();
  const pending = search.run("error");
  const error = new Error("Offline");
  calls[0].reject(error);
  await pending;
  assert.equal(states.at(-1).status, "error");
  assert.equal(states.at(-1).error, error);
});

test("fetch sends encoded input and its signal and returns validated products", async () => {
  const controller = new AbortController();
  const products = await fetchProducts("coffee & tea", {
    signal: controller.signal,
    fetchImpl: async (url, options) => {
      assert.equal(new URL(url, "http://localhost").searchParams.get("q"), "coffee & tea");
      assert.equal(options.signal, controller.signal);
      return Response.json([{ id: 1, name: "Coffee" }]);
    }
  });
  assert.deepEqual(products, [{ id: 1, name: "Coffee" }]);
});

test("HTTP errors reject explicitly rather than acting like successful empty results", async () => {
  await assert.rejects(fetchProducts("x", {
    fetchImpl: async () => new Response("Unavailable", { status: 503 })
  }), /HTTP 503/);
});

test("malformed JSON and an invalid product shape reject", async () => {
  await assert.rejects(fetchProducts("x", {
    fetchImpl: async () => new Response("{")
  }), SyntaxError);
  for (const body of [null, {}, [null], [{ id: "1", name: "Coffee" }]]) {
    await assert.rejects(fetchProducts("x", {
      fetchImpl: async () => Response.json(body)
    }), /invalid product list/);
  }
});

test("the ordering trace finishes sync work, then FIFO microtasks, then the timer", async () => {
  assert.deepEqual(await eventLoopTrace(), ["start", "end", "promise", "microtask", "timer"]);
});

test("closures capture bindings; let loops and var loops produce different callbacks", () => {
  let value = "c";
  const read = () => value;
  value = "co";
  assert.equal(read(), "co");
  const shared = [];
  const separate = [];
  for (var i = 0; i < 3; i++) shared.push(() => i);
  for (let j = 0; j < 3; j++) separate.push(() => j);
  assert.deepEqual(shared.map(fn => fn()), [3, 3, 3]);
  assert.deepEqual(separate.map(fn => fn()), [0, 1, 2]);
});

test("call, apply, bind and arrow receivers behave as described", () => {
  function describe(prefix, suffix) { return `${prefix}${this.name}${suffix}`; }
  const customer = { name: "Ana" };
  assert.equal(describe.call(customer, "[", "]"), "[Ana]");
  assert.equal(describe.apply(customer, ["[", "]"]), "[Ana]");
  assert.equal(describe.bind(customer, "[")("]"), "[Ana]");
  const owner = { name: "Ana", make() { return () => this.name; } };
  assert.equal(owner.make().call({ name: "Ben" }), "Ana");
});

test("spread retains nested sharing whereas structuredClone separates this data", () => {
  const original = { filters: { query: "c" } };
  const shallow = { ...original };
  const deep = structuredClone(original);
  shallow.filters.query = "co";
  assert.equal(original.filters.query, "co");
  assert.equal(deep.filters.query, "c");
});

test("promise combinators handle failure and input order without cancelling siblings", async () => {
  const slow = deferred();
  const combined = Promise.all([slow.promise, Promise.reject(new Error("Unavailable"))]);
  await assert.rejects(combined, /Unavailable/);
  slow.resolve("still completes");
  assert.equal(await slow.promise, "still completes");
  assert.deepEqual(await Promise.allSettled([Promise.resolve(1), Promise.reject("no")]),
    [{ status: "fulfilled", value: 1 }, { status: "rejected", reason: "no" }]);
  assert.equal(await Promise.any([Promise.reject("no"), Promise.resolve("yes")]), "yes");
  await assert.rejects(Promise.any([Promise.reject("no")]), AggregateError);
  await assert.rejects(Promise.race([Promise.reject(new Error("first"))]), /first/);
});
