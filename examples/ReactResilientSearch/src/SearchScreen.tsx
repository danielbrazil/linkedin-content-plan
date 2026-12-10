import { useEffect, useRef, useState } from "react";

type Product = { id: number; name: string; inStock: boolean };
type Search = (query: string, signal: AbortSignal) => Promise<Product[]>;
type Request = { query: string };
type Outcome =
  | { kind: "success"; products: Product[] }
  | { kind: "error"; message: string };
type State = Outcome | { kind: "idle" } | { kind: "loading" };

export function useProductSearch(request: Request | null, search: Search): State {
  const [settled, setSettled] = useState<{
    request: Request; search: Search; outcome: Outcome;
  } | null>(null);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    async function run(current: Request) {
      let outcome: Outcome;
      try {
        outcome = { kind: "success", products: await search(current.query, controller.signal) };
      } catch (error: unknown) {
        outcome = { kind: "error", message: error instanceof Error ? error.message : String(error) };
      }
      if (!controller.signal.aborted) setSettled({ request: current, search, outcome });
    }
    void run(request);
    return () => controller.abort();
  }, [request, search]);

  if (!request) return { kind: "idle" };
  return settled?.request === request && settled.search === search
    ? settled.outcome
    : { kind: "loading" };
}

export function SearchScreen({ search }: { search: Search }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [request, setRequest] = useState<Request | null>(null);
  const [inStockOnly, setInStockOnly] = useState(false);
  const state = useProductSearch(request, search);
  const visible = state.kind === "success"
    ? state.products.filter(product => !inStockOnly || product.inStock)
    : [];

  let status = "";
  if (state.kind === "idle") status = "Enter a product name to start.";
  if (state.kind === "loading") status = `Searching for ${request?.query}...`;
  if (state.kind === "success") {
    status = state.products.length === 0 ? "No matching products. Try another name."
      : visible.length === 0 ? "No in-stock matches. Turn off the filter to see all matches."
      : `${visible.length} ${visible.length === 1 ? "result" : "results"}.`;
  }

  return <main>
    <h1>Product search</h1>
    <form onSubmit={event => {
      event.preventDefault();
      const query = draft.trim();
      setRequest(query ? { query } : null);
    }}>
      <label>Product name <input ref={inputRef} type="search" value={draft}
        onChange={event => setDraft(event.target.value)} /></label>
      <button type="submit">Search</button>
    </form>
    <label><input type="checkbox" checked={inStockOnly}
      onChange={event => setInStockOnly(event.target.checked)} /> In stock only</label>
    <p role="status">{status}</p>
    <section aria-label="Search results" aria-busy={state.kind === "loading"}>
      {state.kind === "error" && <>
        <p role="alert">Search failed: {state.message}</p>
        <button type="button" onClick={() => {
          if (request) {
            inputRef.current?.focus();
            setRequest({ query: request.query });
          }
        }}>Retry search</button>
      </>}
      {visible.length > 0 && <ul>{visible.map(product =>
        <li key={product.id}>{product.name}{product.inStock ? "" : " (out of stock)"}</li>
      )}</ul>}
    </section>
  </main>;
}
