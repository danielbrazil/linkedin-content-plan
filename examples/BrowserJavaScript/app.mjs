import { createLatestSearch, debounce, eventLoopTrace, fetchProducts } from "./search.mjs";

const query = document.querySelector("#query");
const status = document.querySelector("#status");
const results = document.querySelector("#results");
const selection = document.querySelector("#selection");

const search = createLatestSearch(fetchProducts, state => {
  results.replaceChildren();
  if (state.status === "loading") {
    status.textContent = `Searching for "${state.query}"...`;
  } else if (state.status === "error") {
    status.textContent = state.error instanceof Error ? state.error.message : String(state.error);
  } else {
    status.textContent = `${state.products.length} result(s) for "${state.query}".`;
    for (const product of state.products) {
      const row = document.createElement("li");
      const button = document.createElement("button");
      const label = document.createElement("span");
      button.type = "button";
      button.dataset.productId = String(product.id);
      label.textContent = product.name;
      button.append(label);
      row.append(button);
      results.append(row);
    }
  }
});

const delayedSearch = debounce(value => { void search.run(value); }, 250);
query.addEventListener("input", () => {
  search.invalidate();
  delayedSearch.cancel();
  results.replaceChildren();
  const value = query.value.trim();
  status.textContent = value ? "Waiting for a typing pause..." : "Enter a product name.";
  if (value) delayedSearch(value);
});

results.addEventListener("click", event => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("button[data-product-id]");
  if (button && results.contains(button)) {
    selection.textContent = `Selected product ${button.dataset.productId}: ${button.textContent}`;
  }
});

document.querySelector("#trace").addEventListener("click", async () => {
  const trace = await eventLoopTrace();
  document.querySelector("#trace-output").textContent = trace.join(" -> ");
});

globalThis.addEventListener("pagehide", () => {
  delayedSearch.cancel();
  search.invalidate();
});
