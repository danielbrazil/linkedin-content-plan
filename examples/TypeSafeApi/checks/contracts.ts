import {
  describeState, getField, labels, parseOrder, readId,
  type FieldErrors, type LoadState, type Order, type OrderPatch,
  type OrderSnapshot, type OrderSummary, type OrderWithoutNote, type WithRequestId
} from "../src/orders.js";

const order = parseOrder({ id: 106, totalCents: 2000 });
const total: number = getField(order, "totalCents");
const summary: OrderSummary = { id: order.id, totalCents: total };
const withoutNote: OrderWithoutNote = summary;
const patch: OrderPatch = { note: null };
const errors: FieldErrors<Order> = { totalCents: "Must be an integer" };
const correlated: WithRequestId = { ...order, requestId: "local-example" };
readId(correlated);
labels.error.toUpperCase();
describeState({ status: "success", data: order });
void [withoutNote, patch, errors];

// @ts-expect-error External unknown data must be checked before accessing fields.
const unsafeTotal = ({} as unknown).totalCents;
// @ts-expect-error getField accepts keys of the supplied model, not arbitrary strings.
getField(order, "missing");
// @ts-expect-error The selected property's return type remains number.
const wrongTotal: string = getField(order, "totalCents");
// @ts-expect-error The generic constraint requires a numeric id.
readId({ id: "106" });
// @ts-expect-error Success requires validated data.
const missingData: LoadState<Order> = { status: "success" };
// @ts-expect-error Loading has no success data.
const impossibleState: LoadState<Order> = { status: "loading", data: order };
// @ts-expect-error strictNullChecks rejects null for a required number.
const nullId: Order = { id: null, totalCents: 2000 };
// @ts-expect-error With exactOptionalPropertyTypes, omit note instead of assigning undefined.
const undefinedNote: Order = { id: 106, totalCents: 2000, note: undefined };
const snapshot: OrderSnapshot = order;
// @ts-expect-error Readonly blocks assignment through this reference at compile time.
snapshot.totalCents = 1;
// @ts-expect-error The intersection also requires requestId.
const missingRequestId: WithRequestId = order;
// @ts-expect-error A mapped type accepts only known field names.
const misspelledErrors: FieldErrors<Order> = { totals: "Invalid" };
// @ts-expect-error satisfies checks the complete finite set of state labels.
const incompleteLabels = { idle: "Idle" } satisfies Record<LoadState<Order>["status"], string>;

type ExtendedState = LoadState<Order> | { status: "cancelled" };
function incompleteHandler(state: ExtendedState): string {
  switch (state.status) {
    case "idle": return "Idle";
    case "loading": return "Loading";
    case "success": return "Success";
    case "error": return "Error";
    default:
      // @ts-expect-error Adding a state leaves a non-never value in the default branch.
      return state satisfies never;
  }
}
void [unsafeTotal, wrongTotal, missingData, impossibleState, nullId, undefinedNote,
  missingRequestId, misspelledErrors, incompleteLabels, incompleteHandler];
