import { useState } from "react";
import type { Account } from "../../shared/src/types.ts";
import { api } from "./api.ts";
import { useLoad } from "./useLoad.ts";

type Props = {
  token: string;
  asOf: string;
  onAsOfChange: (asOf: string) => void;
  onOpen: (accountId: number) => void;
};

const PAGE_SIZE = 20;

export function AccountsPage({ token, asOf, onAsOfChange, onOpen }: Props) {
  const [page, setPage] = useState(1);

  const result = useLoad(
    async () => {
      const [worklist, accounts] = await Promise.all([
        api.worklist(token, { asOf: asOf || undefined, page, pageSize: PAGE_SIZE }),
        api.accounts(token),
      ]);
      return {
        worklist,
        accountsById: new Map<number, Account>(accounts.map((item) => [item.id, item])),
      };
    },
    [token, asOf, page],
  );

  const header = (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
      <h2>Worklist{result.state === "ready" ? ` (${result.data.worklist.total})` : ""}</h2>
      <label>
        As of{" "}
        <input
          type="date"
          value={asOf}
          onChange={(e) => {
            setPage(1);
            onAsOfChange(e.target.value);
          }}
        />
      </label>
    </div>
  );

  if (result.state === "loading") {
    return (
      <section>
        {header}
        <p>Loading worklist...</p>
      </section>
    );
  }

  if (result.state === "error") {
    return (
      <section>
        {header}
        <p className="error" role="alert">
          Could not load worklist ({result.message}).
        </p>
      </section>
    );
  }

  const { worklist, accountsById } = result.data;
  if (worklist.items.length === 0) {
    return (
      <section>
        {header}
        <p>No accounts in your book.</p>
      </section>
    );
  }

  const totalPages = Math.max(1, Math.ceil(worklist.total / worklist.pageSize));

  return (
    <section>
      {header}
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>City</th>
            <th>Status</th>
            <th>Tier</th>
            <th>Reasons</th>
          </tr>
        </thead>
        <tbody>
          {worklist.items.map((item) => {
            const account = accountsById.get(item.accountId);
            return (
              <tr key={item.accountId}>
                <td>
                  <button className="link" onClick={() => onOpen(item.accountId)}>
                    {account?.name ?? `Account ${item.accountId}`}
                  </button>
                </td>
                <td>{account?.city ?? ""}</td>
                <td>{item.status}</td>
                <td>{item.tier}</td>
                <td>{item.reasons.join(", ")}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
        <span className="muted">
          Page {worklist.page} of {totalPages} ({worklist.total} total)
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <button disabled={worklist.page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            Previous
          </button>
          <button disabled={worklist.page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
