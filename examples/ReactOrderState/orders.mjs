import { createElement as h, useEffect, useReducer, useRef, useState } from "react";

function OrderRow({ order }) {
  const [note, setNote] = useState("");
  return h("li", null, h("label", null, `Note for ${order.id}`,
    h("input", { value: note, onChange: event => setNote(event.target.value) })));
}

export function OrderList({ orders, keyByPosition = false }) {
  const [reversed, setReversed] = useState(false);
  const visible = reversed ? [...orders].reverse() : orders;
  return h("section", null,
    h("button", { onClick: () => setReversed(value => !value) }, "Reverse orders"),
    h("ul", null, visible.map((order, index) =>
      h(OrderRow, { key: keyByPosition ? index : order.id, order }))));
}

export function Quantity({ useSnapshot = false }) {
  const [quantity, setQuantity] = useState(1);
  function addThree() {
    for (let i = 0; i < 3; i++) {
      if (useSnapshot) setQuantity(quantity + 1);
      else setQuantity(previous => previous + 1);
    }
  }
  return h("section", null, h("output", null, quantity),
    h("button", { onClick: addThree }, "Add three"));
}

export function StockStatus({ orderId, subscribe }) {
  const [update, setUpdate] = useState(null);
  useEffect(() => subscribe(orderId, status => setUpdate({ orderId, status })),
    [orderId, subscribe]);
  return h("output", null, update?.orderId === orderId ? update.status : "Waiting for stock");
}

export function orderReducer(state, action) {
  switch (action.type) {
    case "selected": return { orderId: action.orderId, quantity: 1 };
    case "added": return { ...state, quantity: state.quantity + 1 };
    default: throw new Error(`Unknown order action: ${action.type}`);
  }
}

export function OrderEditor() {
  const [state, dispatch] = useReducer(orderReducer, { orderId: 106, quantity: 1 });
  const noteInput = useRef(null);
  return h("section", null,
    h("output", null, `Order ${state.orderId}: ${state.quantity}`),
    h("output", null, `${state.quantity * 500} cents`),
    h("button", { onClick: () => dispatch({ type: "added" }) }, "Add one"),
    h("button", { onClick: () => dispatch({ type: "selected", orderId: 105 }) }, "Select 105"),
    h("input", { ref: noteInput, "aria-label": "Editor note" }),
    h("button", { onClick: () => noteInput.current?.focus() }, "Focus note"));
}
