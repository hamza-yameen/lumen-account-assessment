import type { Order, Product } from "../../shared/src/types.ts";
import { api } from "./api.ts";
import { formatPence, formatPlacedAt } from "./format.ts";
import { useLoad } from "./useLoad.ts";

type Props = {
  token: string;
  accountId: number;
  asOf: string;
  onBack: () => void;
};

function orderTotal(order: Order): number {
  return order.lines.reduce((sum, line) => sum + line.qty * line.unitPricePence, 0);
}

export function AccountPage({ token, accountId, asOf, onBack }: Props) {
  const detail = useLoad(
    async () => {
      const [account, health, orders, menu, products] = await Promise.all([
        api.account(token, accountId),
        api.health(token, accountId, asOf || undefined),
        api.orders(token, accountId),
        api.menu(token, accountId),
        api.products(token),
      ]);
      return {
        account,
        health,
        orders,
        menu,
        products: new Map<number, Product>(products.map((item) => [item.id, item])),
      };
    },
    [token, accountId, asOf],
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

  const { account, health, orders, menu, products } = detail.data;
  const productName = (id: number) => products.get(id)?.name ?? `Product ${id}`;
  const { coverage, cadence, dropped, revenue, tier } = health.signals;

  return (
    <section>
      {back}
      <h2>{account.name}</h2>
      <p className="muted">
        {account.city} &middot; {account.timezone} &middot; opened {account.openedOn}
      </p>

      <h3>Health (as of {health.asOf})</h3>
      <p>
        <strong>Status:</strong> {health.status} &middot; <strong>Tier:</strong> {health.tier} &middot;{" "}
        <strong>Reasons:</strong> {health.reasons.length > 0 ? health.reasons.join(", ") : "None"}
      </p>
      <table>
        <thead>
          <tr>
            <th>Signal</th>
            <th>Level</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Coverage</td>
            <td>{coverage.level}</td>
            <td>
              {coverage.ratio === null
                ? "n/a"
                : `${Math.round(coverage.ratio * 100)}% (${coverage.covered.length} covered, ${coverage.missing.length} missing)`}
            </td>
          </tr>
          <tr>
            <td>Cadence</td>
            <td>{cadence.level ?? "n/a"}</td>
            <td>
              {cadence.daysSinceLastOrder === null
                ? "n/a"
                : `${cadence.daysSinceLastOrder}d since last order (usual: ${cadence.usualGapDays ?? "n/a"}d)`}
            </td>
          </tr>
          <tr>
            <td>Dropped</td>
            <td>{dropped.level}</td>
            <td>{dropped.products.length} dropped</td>
          </tr>
          <tr>
            <td>Revenue</td>
            <td>{revenue.level ?? "n/a"}</td>
            <td>
              {formatPence(revenue.currentPence)} vs {formatPence(revenue.previousPence)}
              {revenue.change === null ? "" : ` (${Math.round(revenue.change * 100)}%)`}
            </td>
          </tr>
          <tr>
            <td>Tier</td>
            <td>{tier.level}</td>
            <td>
              {tier.current} (was {tier.previous})
            </td>
          </tr>
        </tbody>
      </table>

      <h3>Products to pitch</h3>
      {coverage.missing.length === 0 ? (
        <p>No products to pitch.</p>
      ) : (
        <ul>
          {coverage.missing.map((id) => (
            <li key={id}>{productName(id)}</li>
          ))}
        </ul>
      )}

      <h3>Products to win back</h3>
      {dropped.products.length === 0 ? (
        <p>No products to win back.</p>
      ) : (
        <ul>
          {dropped.products.map((id) => (
            <li key={id}>{productName(id)}</li>
          ))}
        </ul>
      )}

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
