import type { Order, Product } from "../../shared/src/types.ts";
import { api } from "./api.ts";
import { formatPence, formatPlacedAt } from "./format.ts";
import { useLoad } from "./useLoad.ts";

type Props = {
  token: string;
  accountId: number;
  onBack: () => void;
};

function orderTotal(order: Order): number {
  return order.lines.reduce((sum, line) => sum + line.qty * line.unitPricePence, 0);
}

export function AccountPage({ token, accountId, onBack }: Props) {
  const detail = useLoad(
    async () => {
      const [account, orders, menu, products] = await Promise.all([
        api.account(token, accountId),
        api.orders(token, accountId),
        api.menu(token, accountId),
        api.products(token),
      ]);
      return { account, orders, menu, products: new Map<number, Product>(products.map((item) => [item.id, item])) };
    },
    [token, accountId],
  );

  const back = (
    <button className="link" onClick={onBack}>
      &larr; All accounts
    </button>
  );

  if (detail.state === "loading") return <p>Loading account...</p>;
  if (detail.state === "error") {
    return (
      <section>
        {back}
        <p className="error" role="alert">
          Could not load this account ({detail.message}).
        </p>
      </section>
    );
  }

  const { account, orders, menu, products } = detail.data;
  const productName = (id: number) => products.get(id)?.name ?? `Product ${id}`;

  return (
    <section>
      {back}
      <h2>{account.name}</h2>
      <p className="muted">
        {account.city} &middot; {account.timezone} &middot; opened {account.openedOn}
      </p>

      <h3>Menu</h3>
      {menu.length === 0 ? (
        <p>No treatments on the menu.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Treatment</th>
              <th>Products</th>
              <th>Added</th>
              <th>Removed</th>
            </tr>
          </thead>
          <tbody>
            {menu.map((treatment) => (
              <tr key={treatment.id}>
                <td>{treatment.name}</td>
                <td>{treatment.productIds.map(productName).join(", ")}</td>
                <td>{treatment.addedOn}</td>
                <td>{treatment.removedOn ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h3>Orders ({orders.length})</h3>
      {orders.length === 0 ? (
        <p>No orders yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Placed</th>
              <th>Kind</th>
              <th>Lines</th>
              <th className="number">Total</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <td>{formatPlacedAt(order.placedAt, account.timezone)}</td>
                <td>{order.kind}</td>
                <td>
                  {order.lines.map((line) => `${line.qty} x ${productName(line.productId)}`).join(", ")}
                </td>
                <td className="number">{formatPence(orderTotal(order))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
