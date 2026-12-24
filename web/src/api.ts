import type { Account, ManagerInfo, MenuTreatment, Order, Product } from "../../shared/src/types.ts";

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

export const api = {
  me: (token: string) => get<ManagerInfo>("/api/managers/me", token),
  accounts: (token: string) => get<Account[]>("/api/accounts", token),
  account: (token: string, id: number) => get<Account>(`/api/accounts/${id}`, token),
  orders: (token: string, id: number) => get<Order[]>(`/api/accounts/${id}/orders`, token),
  menu: (token: string, id: number) => get<MenuTreatment[]>(`/api/accounts/${id}/menu`, token),
  products: (token: string) => get<Product[]>("/api/products", token),
};
