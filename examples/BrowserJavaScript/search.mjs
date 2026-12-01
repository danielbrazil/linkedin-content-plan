export function debounce(callback, delay, timers = globalThis) {
  let timer;
  function debounced(...args) {
    timers.clearTimeout(timer);
    timer = timers.setTimeout(() => callback.apply(this, args), delay);
  }
  debounced.cancel = () => timers.clearTimeout(timer);
  return debounced;
}

export function throttleLeading(callback, interval, now = () => performance.now()) {
  let last = -Infinity;
  return function (...args) {
    const time = now();
    if (time - last >= interval) {
      last = time;
      callback.apply(this, args);
    }
  };
}

export async function fetchProducts(query, { signal, fetchImpl = fetch } = {}) {
  const response = await fetchImpl(`/api/products?${new URLSearchParams({ q: query })}`, { signal });
  if (!response.ok) {
    throw new Error(`Search failed: HTTP ${response.status}`);
  }
  const products = await response.json();
  if (!Array.isArray(products) || !products.every(product =>
    product !== null && typeof product === "object" &&
    Number.isInteger(product.id) && typeof product.name === "string")) {
    throw new TypeError("Search returned an invalid product list");
  }
  return products;
}

export function createLatestSearch(request, onState) {
  let version = 0;
  let controller;

  function invalidate() {
    version++;
    controller?.abort();
  }

  async function run(query) {
    invalidate();
    const current = version;
    controller = new AbortController();
    const { signal } = controller;
    onState({ status: "loading", query });
    try {
      const products = await request(query, { signal });
      if (current === version && !signal.aborted) {
        onState({ status: "success", query, products });
      }
    } catch (error) {
      if (current === version && !signal.aborted) {
        onState({ status: "error", query, error });
      }
    }
  }

  return { run, invalidate };
}

export function eventLoopTrace() {
  return new Promise(resolve => {
    const trace = ["start"];
    setTimeout(() => {
      trace.push("timer");
      resolve(trace);
    }, 0);
    Promise.resolve().then(() => trace.push("promise"));
    queueMicrotask(() => trace.push("microtask"));
    trace.push("end");
  });
}
