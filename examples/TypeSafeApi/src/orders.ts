export interface Order {
  id: number;
  totalCents: number;
  note?: string | null;
}

export type LoadState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; message: string };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseOrder(value: unknown): Order {
  if (!isRecord(value)) throw new TypeError("Order must be an object");
  if (typeof value.id !== "number" || !Number.isSafeInteger(value.id) || value.id <= 0) {
    throw new TypeError("Order.id must be a positive safe integer");
  }
  if (typeof value.totalCents !== "number" ||
      !Number.isSafeInteger(value.totalCents) || value.totalCents < 0) {
    throw new TypeError("Order.totalCents must be a non-negative safe integer");
  }
  const order: Order = { id: value.id, totalCents: value.totalCents };
  if ("note" in value) {
    if (value.note !== null && typeof value.note !== "string") {
      throw new TypeError("Order.note must be a string or null when present");
    }
    order.note = value.note;
  }
  return order;
}

export async function fetchValidated<T>(
  url: string,
  parse: (value: unknown) => T,
  fetchImpl: typeof fetch = fetch
): Promise<T> {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Request failed: HTTP ${response.status}`);
  const value: unknown = await response.json();
  return parse(value);
}

export async function loadOrder(
  url: string,
  onState: (state: LoadState<Order>) => void,
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  onState({ status: "loading" });
  let order: Order;
  try {
    order = await fetchValidated(url, parseOrder, fetchImpl);
  } catch (error: unknown) {
    onState({ status: "error", message: error instanceof Error ? error.message : String(error) });
    return;
  }
  onState({ status: "success", data: order });
}

export function assertNever(value: never): never {
  throw new Error(`Unexpected state: ${JSON.stringify(value)}`);
}

export function describeState(state: LoadState<Order>): string {
  switch (state.status) {
    case "idle": return "No order requested";
    case "loading": return "Loading order...";
    case "success": return `Order ${state.data.id}: ${state.data.totalCents} cents`;
    case "error": return `Could not load order: ${state.message}`;
    default: return assertNever(state);
  }
}

export function getField<T, K extends keyof T>(value: T, key: K): T[K] {
  return value[key];
}

export function readId<T extends { id: number }>(value: T): number {
  return value.id;
}

export type FieldErrors<T> = { [K in keyof T]?: string };
export type OrderSummary = Pick<Order, "id" | "totalCents">;
export type OrderWithoutNote = Omit<Order, "note">;
export type OrderPatch = Partial<Pick<Order, "note">>;
export type OrderSnapshot = Readonly<Order>;
export type WithRequestId = Order & { requestId: string };

export const labels = {
  idle: "Not started",
  loading: "Loading",
  success: "Loaded",
  error: "Failed"
} satisfies Record<LoadState<Order>["status"], string>;
