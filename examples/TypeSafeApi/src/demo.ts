import { describeState, loadOrder } from "./orders.js";

for (const totalCents of ["2000", 2000]) {
  console.log(`Response totalCents: ${JSON.stringify(totalCents)}`);
  await loadOrder("https://example.invalid/orders/106",
    state => console.log(describeState(state)),
    async () => Response.json({ id: 106, totalCents }));
}
