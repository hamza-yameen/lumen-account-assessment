import type { Account, Health, ManagerInfo, MenuTreatment, Order, Product, Worklist } from "../../shared/src/types.ts";

/** An API call that did not return 2xx. `code` is the `error` field of the response. */
export class ApiFailure extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string) {
    super(`${status} ${code}`);
    this.status = status;
    this.code = code;
  }
}

async function get<T>(path: string, token: string): Promise<T> {
  const response = await fetch(path, { headers: { "x-manager-token": token } });
  if (!response.ok) {
    let code = "request_failed";
    try {
      const body = (await response.json()) as { error?: string };
      code = body.error ?? code;
    } catch {
      // Not JSON: keep the default code.
    }
    throw new ApiFailure(response.status, code);
  }
  return (await response.json()) as T;
}

function withQuery(path: string, params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) qs.set(k, String(v));
  }
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

export const api = {
  me: (token: string) => get<ManagerInfo>("/api/managers/me", token),
  accounts: (token: string) => get<Account[]>("/api/accounts", token),
  account: (token: string, id: number) => get<Account>(`/api/accounts/${id}`, token),
  orders: (token: string, id: number) => get<Order[]>(`/api/accounts/${id}/orders`, token),
  menu: (token: string, id: number) => get<MenuTreatment[]>(`/api/accounts/${id}/menu`, token),
  products: (token: string) => get<Product[]>("/api/products", token),
  worklist: (token: string, params: { asOf?: string; page?: number; pageSize?: number } = {}) =>
    get<Worklist>(withQuery("/api/managers/me/worklist", params), token),
  health: (token: string, id: number, asOf?: string) =>
    get<Health>(withQuery(`/api/accounts/${id}/health`, { asOf }), token),
};
