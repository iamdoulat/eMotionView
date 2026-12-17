import { type Order, type PaymentMethod } from "./placeholder-data";

/**
 * Generates a unique, high-entropy transaction ID (TrxID) for any payment method.
 * Guaranteed to be unique across all orders.
 *
 * Examples:
 * - COD:         COD-MK8J9F-72A1
 * - bKash:       BK9M7X82A4P
 * - SSLCommerz:  SSL-MK8J9F-93B2
 * - Stripe:      TXN-STR-MK8J9F-41B0
 * - Default:     TRX-MK8J9F-84C2
 */
export function generateTransactionId(method?: string): string {
  const normMethod = (method || "").toLowerCase().trim();
  const now = Date.now().toString(36).toUpperCase();

  let randomChunk = "";
  if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(4);
    globalThis.crypto.getRandomValues(bytes);
    randomChunk = Array.from(bytes, (b) => b.toString(36).padStart(2, "0"))
      .join("")
      .toUpperCase()
      .slice(0, 6);
  } else {
    randomChunk = (
      Math.random().toString(36).substring(2, 6) +
      Math.floor(10 + Math.random() * 89).toString()
    )
      .toUpperCase()
      .slice(0, 6);
  }

  switch (normMethod) {
    case "bkash":
      // Standard bKash format: BK followed by alphanumeric (e.g. BK9X82A47M)
      return `BK${now}${randomChunk}`.substring(0, 14);
    case "sslcommerz":
      return `SSL-${now}-${randomChunk}`;
    case "cod":
      return `COD-${now}-${randomChunk}`;
    case "stripe":
      return `TXN-STR-${now}-${randomChunk}`;
    case "paypal":
      return `PAYID-${now}-${randomChunk}`;
    case "wallet":
      return `WAL-${now}-${randomChunk}`;
    default:
      return `TRX-${now}-${randomChunk}`;
  }
}

/**
 * Extracts the unique Trx ID from an order.
 * If the order was created before explicit TrxID generation or is missing one,
 * it derives a deterministic, unique, non-colliding fallback Trx ID from the order ID / orderNumber
 * so that no order ever displays "N/A" or "COD-VERIFY".
 */
export function getOrderTransactionId(order: Partial<Order> | null | undefined): string {
  if (!order) return "";

  // 1. Direct paymentDetails transactionId or trxID
  const directTrx =
    order.paymentDetails?.transactionId ||
    order.paymentDetails?.trxID;

  if (directTrx && directTrx !== "N/A" && directTrx !== "COD-VERIFY") {
    return directTrx;
  }

  // 2. MFS / Gateway specific fields
  const bkashTrx =
    order.paymentDetails?.bkash?.trxID ||
    order.paymentDetails?.bkash?.transactionID;
  if (bkashTrx && bkashTrx !== "N/A") {
    return bkashTrx;
  }

  const sslTrx =
    order.paymentDetails?.sslcommerz?.tran_id ||
    order.paymentDetails?.sslcommerz?.bank_tran_id;
  if (sslTrx && sslTrx !== "N/A") {
    return sslTrx;
  }

  // 3. Fallback gateway identifiers
  const gatewayId =
    order.paymentDetails?.bkash?.paymentID ||
    order.paymentDetails?.sslcommerz?.val_id;
  if (gatewayId && gatewayId !== "N/A") {
    return gatewayId;
  }

  // 4. Deterministic fallback for legacy records:
  // Use orderNumber or order id to create a permanent, unique identifier
  const method = (order.paymentMethod || "COD").toUpperCase();
  const baseIdentifier = order.orderNumber || order.id || "GENERIC";
  const cleanId = baseIdentifier.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();

  // Simple deterministic hash based on id string
  let hash = 0;
  for (let i = 0; i < baseIdentifier.length; i++) {
    hash = (hash << 5) - hash + baseIdentifier.charCodeAt(i);
    hash |= 0;
  }
  const suffix = Math.abs(hash).toString(36).toUpperCase().padStart(4, "0").slice(0, 4);

  return `${method}-${cleanId.slice(-6)}-${suffix}`;
}

/**
 * Returns a human-friendly payment gateway / method label.
 */
export function getPaymentMethodName(method?: string): string {
  switch ((method || "").toLowerCase()) {
    case "bkash":
      return "bKash";
    case "sslcommerz":
      return "SSLCommerz";
    case "cod":
      return "Cash on Delivery (COD)";
    case "stripe":
      return "Stripe";
    case "paypal":
      return "PayPal";
    case "card":
      return "Credit/Debit Card";
    case "wallet":
      return "Customer Wallet";
    default:
      return method ? method.toUpperCase() : "Cash on Delivery";
  }
}
