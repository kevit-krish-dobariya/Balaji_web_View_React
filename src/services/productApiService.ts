import type { Product } from '../types/product';
import { environment } from '../environments/environment';

export interface ProductsResponse {
  totalCount: number;
  success: boolean;
  products: Product[];
}

export interface OrderUnit {
  unitType: 'Packet' | 'Patti' | 'Box Bunch';
  quantity: number;
}

export interface OrderProduct {
  productCode: string;
  productName: string;
  units: OrderUnit[];
}

export interface CreateOrderPayload {
  retailerId: string;
  dealerId: string;
  products: OrderProduct[];
  source: string;
}

export interface SubmitOrderResponse {
  status: string;
  order_Name: string;
  order_ID: string;
}

export interface OrderAcknowledgementItem {
  item_name: string;
  box_qty: number;
  patti_qty: number;
  pkt_qty: number;
  amount_inr: number;
}

export interface OrderAcknowledgementPayload {
  name: string;
  distributorName: string;
  orderNumber: string;
  orderDate: string;
  contactNumber: string;
  total_amount_inr: number;
  items: OrderAcknowledgementItem[];
}

// Angular's AuthInterceptor attached the right bearer token to every
// outgoing request based on its URL (the decrypt-payload endpoint gets a
// different token than the rest of the API) — fetch has no interceptor
// chain, so that same per-URL decision is made explicitly here instead.
export async function apiPost<TResponse>(path: string, body: unknown): Promise<TResponse> {
  const url = `${environment.apiUrl}${path}`;
  const token = path.includes('/custom/utility/decrypt-payload')
    ? environment.decryptApiToken
    : environment.apiToken;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: token,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Request to ${path} failed with status ${res.status}`);
  }
  return res.json() as Promise<TResponse>;
}

class ProductApiService {
  fetchProducts(dealerId: string): Promise<ProductsResponse> {
    return apiPost<ProductsResponse>('/custom/balaji/products', { dealerId });
  }

  submitOrder(payload: CreateOrderPayload): Promise<SubmitOrderResponse> {
    return apiPost<SubmitOrderResponse>('/custom/balaji/order', payload);
  }

  generateOrderAcknowledgement(
    payload: OrderAcknowledgementPayload,
  ): Promise<unknown> {
    return apiPost<unknown>('/custom/balaji/pdf/acknowledgement', payload);
  }

  decryptPayload(encryptedPayload: string): Promise<{
    dealerId: string;
    contactNumber: string;
    retailerId: string;
    name: string;
    distributorName: string;
  }> {
    return apiPost('/custom/utility/decrypt-payload', { encryptedPayload });
  }
}

export const productApiService = new ProductApiService();
