import test, { after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { JSDOM } from "jsdom";
import { SearchScreen } from "./dist/SearchScreen.js";

const dom = new JSDOM("<!doctype html><html><body></body></html>");
globalThis.window = dom.window;
globalThis.document = dom.window.document;
const { render, screen, cleanup, act } = await import("@testing-library/react");
const { default: userEvent } = await import("@testing-library/user-event");
afterEach(cleanup);
after(() => dom.window.close());

const coffee = { id: 1, name: "Coffee", inStock: true };
const cookie = { id: 2, name: "Cookie", inStock: false };

function setup() {
  const calls = [];
  function search(query, signal) {
    return new Promise((resolve, reject) => calls.push({ query, signal, resolve, reject }));
  }
  const user = userEvent.setup();
  const view = render(h(SearchScreen, { search }));
  const input = screen.getByRole("searchbox", { name: "Product name" });
  async function submit(query) {
    await user.clear(input);
    await user.type(input, query);
    await user.keyboard("{Enter}");
  }
  return { user, view, calls, input, submit };
}

test("keyboard submission keeps input focus and exposes loading then results", async () => {
  const { user, input, calls } = setup();
  await user.tab();
  assert.equal(document.activeElement, input);
  await user.keyboard("co{Enter}");
  assert.equal(calls[0].query, "co");
  assert.match(screen.getByRole("status").textContent, /Searching for co/);
  assert.equal(screen.getByRole("region", { name: "Search results", busy: true }).getAttribute("aria-busy"), "true");
  await act(() => calls[0].resolve([coffee, cookie]));
  assert.equal(screen.getByRole("status").textContent, "2 results.");
  assert.equal(screen.getByRole("region", { name: "Search results" }).getAttribute("aria-busy"), "false");
  assert.equal(document.activeElement, input);
});

test("late c response cannot overwrite co even if the transport ignores abort", async () => {
  const { submit, calls } = setup();
  await submit("c");
  await submit("co");
  assert.equal(calls[0].signal.aborted, true);
  await act(() => calls[1].resolve([coffee]));
  await act(() => calls[0].resolve([cookie]));
  assert.ok(screen.getByText("Coffee"));
  assert.equal(screen.queryByText(/Cookie/), null);
});

test("empty search and client-filter empty state differ without another request", async () => {
  const { submit, calls, user } = setup();
  await submit("no match");
  await act(() => calls[0].resolve([]));
  assert.match(screen.getByRole("status").textContent, /No matching products/);
  await submit("cookie");
  await act(() => calls[1].resolve([cookie]));
  await user.tab();
  assert.equal(document.activeElement, screen.getByRole("button", { name: "Search" }));
  await user.tab();
  assert.equal(document.activeElement, screen.getByRole("checkbox", { name: "In stock only" }));
  await user.keyboard(" ");
  assert.match(screen.getByRole("status").textContent, /No in-stock matches/);
  assert.equal(calls.length, 2);
});

test("a current failure alerts the reader; Retry submits the failed query again", async () => {
  const { submit, calls, user, input } = setup();
  await submit("co");
  await act(() => calls[0].reject(new Error("Offline")));
  assert.match(screen.getByRole("alert").textContent, /Offline/);
  await user.tab();
  await user.tab();
  await user.tab();
  assert.equal(document.activeElement, screen.getByRole("button", { name: "Retry search" }));
  await user.keyboard("{Enter}");
  assert.equal(document.activeElement, input);
  assert.deepEqual(calls.map(call => call.query), ["co", "co"]);
  await act(() => calls[1].resolve([coffee]));
  assert.equal(screen.queryByRole("alert"), null);
  assert.ok(screen.getByText("Coffee"));
});

test("unmount aborts the active request", async () => {
  const { submit, calls, view } = setup();
  await submit("co");
  view.unmount();
  assert.equal(calls[0].signal.aborted, true);
  await act(() => calls[0].reject(new Error("Late failure")));
});
