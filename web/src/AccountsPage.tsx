import { api } from "./api.ts";
import { useLoad } from "./useLoad.ts";

type Props = {
  token: string;
  onOpen: (accountId: number) => void;
};

export function AccountsPage({ token, onOpen }: Props) {
  const accounts = useLoad(() => api.accounts(token), [token]);

  if (accounts.state === "loading") return <p>Loading accounts...</p>;
  if (accounts.state === "error") {
    return (
      <p className="error" role="alert">
        Could not load accounts ({accounts.message}).
      </p>
    );
  }
  if (accounts.data.length === 0) return <p>No accounts in your book.</p>;

  return (
    <section>
      <h2>Accounts ({accounts.data.length})</h2>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>City</th>
            <th>Time zone</th>
            <th>Opened</th>
          </tr>
        </thead>
        <tbody>
          {accounts.data.map((account) => (
            <tr key={account.id}>
              <td>
                <button className="link" onClick={() => onOpen(account.id)}>
                  {account.name}
                </button>
              </td>
              <td>{account.city}</td>
              <td>{account.timezone}</td>
              <td>{account.openedOn}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
