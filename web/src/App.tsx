import { useState } from "react";
import type { ManagerInfo } from "../../shared/src/types.ts";
import { AccountPage } from "./AccountPage.tsx";
import { AccountsPage } from "./AccountsPage.tsx";
import { SignIn } from "./SignIn.tsx";

type Session = { token: string; manager: ManagerInfo };

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [asOf, setAsOf] = useState("2026-11-30");

  if (!session) {
    return <SignIn onSignedIn={(token, manager) => setSession({ token, manager })} />;
  }

  function signOut() {
    setSession(null);
    setAccountId(null);
  }

  return (
    <>
      <header>
        <strong>Lumen Supply</strong>
        <span>
          {session.manager.name} ({session.manager.role}){" "}
          <button className="link" onClick={signOut}>
            Sign out
          </button>
        </span>
      </header>
      <main>
        {accountId === null ? (
          <AccountsPage token={session.token} asOf={asOf} onAsOfChange={setAsOf} onOpen={setAccountId} />
        ) : (
          <AccountPage token={session.token} accountId={accountId} asOf={asOf} onBack={() => setAccountId(null)} />
        )}
      </main>
    </>
  );
}
