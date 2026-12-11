import type { Order } from "@/types/commerce";

export type CheckoutReplayDecision =
  | "picker"
  | "success"
  | "stripe"
  | "processing"
  | "retry";

export function checkoutReplayDecision(
  order: Order,
  picker: boolean,
  _now = Date.now(),
): CheckoutReplayDecision {
  if (order.status === "cancelled" || order.status === "refunded") return "retry";
  if (order.status === "paid" || order.status === "fulfilled" || order.status === "completed") {
    return "success";
  }
  if (picker) return "picker";
  if (order.stripe_session_id) return "stripe";
  return "processing";
}
