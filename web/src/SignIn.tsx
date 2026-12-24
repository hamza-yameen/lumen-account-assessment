import { useState } from "react";
import type { FormEvent } from "react";
import type { ManagerInfo } from "../../shared/src/types.ts";
import { ApiFailure, api } from "./api.ts";

type Props = {
  onSignedIn: (token: string, manager: ManagerInfo) => void;
};

export function SignIn({ onSignedIn }: Props) {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = token.trim();
    if (value === "") return;
    setBusy(true);
    setError(null);
    try {
      onSignedIn(value, await api.me(value));
    } catch (failure) {
      const unauthorized = failure instanceof ApiFailure && failure.status === 401;
      setError(unauthorized ? "That token was not recognised." : "Could not reach the API. Is the server running?");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="sign-in">
      <h1>Lumen Supply</h1>
      <p>Paste your manager token to sign in.</p>
      <form onSubmit={submit}>
        <label htmlFor="token">Manager token</label>
        <input
          id="token"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          autoFocus
        />
        <button type="submit" disabled={busy || token.trim() === ""}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
