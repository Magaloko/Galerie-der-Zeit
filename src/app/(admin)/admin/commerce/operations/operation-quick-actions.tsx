import { OperationForm } from "./operation-form";
import type { OrderOperationRow } from "@/lib/db/order-operations";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import {
  operationClaimStatusAction,
  operationExchangeStatusAction,
  operationFulfillmentCreateAction,
  operationPaymentPaidAction,
  operationRefundRecordAction,
  operationRestockAction,
  operationReturnReceiveAction,
  operationTrackingSaveAction,
  operationWebhookProcessedAction,
} from "./actions";

function ShippingCarrierSelect() {
  return <label className="block text-xs">Перевозчик
    <select name="tracking_carrier" defaultValue="austrian_post" className="field-input">
      <option value="austrian_post">Österreichische Post</option><option value="other">Другой перевозчик</option>
    </select>
    <span>Для Österreichische Post ссылка автоматическая; для другого перевозчика нужен HTTPS URL.</span>
  </label>;
}

export function OperationQuickActions({ operation }: { operation: OrderOperationRow }) {
  const id = parseOperationId(operation.operation_id);
  const orderId = operation.order_id ?? undefined;

  if (operation.operation_type === "payment_pending" && orderId) {
    return (
      <OperationForm action={operationPaymentPaidAction.bind(null, orderId)}>
        <button className="btn-coral btn-coral-sm">Als bezahlt markieren</button>
      </OperationForm>
    );
  }

  if (operation.operation_type === "fulfillment_due" && orderId) {
    return (
      <OperationForm action={operationFulfillmentCreateAction.bind(null, orderId)} className="space-y-2 min-w-56">
        <input name="provider" defaultValue={operation.provider ?? "manual"} className="field-input" placeholder="Provider" />
        <ShippingCarrierSelect />
        <input name="tracking_nummer" className="field-input" placeholder="Tracking optional" />
        <input name="tracking_url" className="field-input" placeholder="Tracking URL optional" />
        <button className="btn-coral btn-coral-sm">Fulfillment erstellen</button>
      </OperationForm>
    );
  }

  if (operation.operation_type === "tracking_missing" && orderId) {
    return (
      <OperationForm action={operationTrackingSaveAction.bind(null, orderId)} className="space-y-2 min-w-56">
        <ShippingCarrierSelect />
        <input name="tracking_nummer" className="field-input" placeholder="Tracking-Nummer" required />
        <input name="tracking_url" className="field-input" placeholder="Tracking URL optional" />
        <button className="btn-coral btn-coral-sm">Сохранить отправку и уведомить клиента</button>
      </OperationForm>
    );
  }

  if (operation.queue === "webhook" && id.kind === "webhook" && id.provider && id.eventId) {
    return (
      <OperationForm action={operationWebhookProcessedAction.bind(null, id.provider, id.eventId, operation.order_id)}>
        <button className="btn-line">Processed markieren</button>
      </OperationForm>
    );
  }

  if (operation.queue === "return" && id.resourceId) {
    return (
      <OperationForm action={operationReturnReceiveAction.bind(null, id.resourceId)} className="space-y-2 min-w-48">
        <label className="flex items-center gap-2 text-xs muted">
          <input type="checkbox" name="restock_now" />
          direkt restocken
        </label>
        <button className="btn-coral btn-coral-sm">Return empfangen</button>
      </OperationForm>
    );
  }

  if (operation.queue === "refund" && id.resourceId) {
    return (
      <OperationForm action={operationRefundRecordAction.bind(null, id.resourceId)} className="space-y-2 min-w-56">
        <input
          type="hidden"
          name="refund_idempotency_key"
          value={`operations:${operation.operation_id}:${operation.amount_cents ?? 0}`}
        />
        <input
          name="refund_amount"
          defaultValue={operation.amount_cents ? String((operation.amount_cents / 100).toFixed(2)) : ""}
          className="field-input"
          placeholder="Refund Betrag"
          required
        />
        <input name="refund_provider" defaultValue="manual" className="field-input" placeholder="Provider" />
        <input name="refund_reference" className="field-input" placeholder="Reference optional" />
        <button className="btn-coral btn-coral-sm">Refund erfassen</button>
      </OperationForm>
    );
  }

  if (operation.queue === "restock" && id.resourceId) {
    return (
      <OperationForm action={operationRestockAction.bind(null, id.resourceId)}>
        <button className="btn-coral btn-coral-sm">Restock auslösen</button>
      </OperationForm>
    );
  }

  if (operation.queue === "exchange" && id.resourceId) {
    return (
      <OperationForm action={operationExchangeStatusAction.bind(null, id.resourceId)} className="space-y-2 min-w-56">
        <select name="status" defaultValue={operation.status === "requested" ? "approved" : operation.status} className="field-input">
          <option value="approved">approved</option>
          <option value="shipped">shipped</option>
          <option value="completed">completed</option>
          <option value="rejected">rejected</option>
          <option value="cancelled">cancelled</option>
        </select>
        <input name="tracking_nummer" className="field-input" placeholder="Tracking optional" />
        <input name="tracking_url" className="field-input" placeholder="Tracking URL optional" />
        <button className="btn-coral btn-coral-sm">Exchange aktualisieren</button>
      </OperationForm>
    );
  }

  if (operation.queue === "claim" && id.resourceId) {
    return (
      <OperationForm action={operationClaimStatusAction.bind(null, id.resourceId)} className="space-y-2 min-w-56">
        <select name="status" defaultValue={operation.status === "open" ? "reviewing" : operation.status} className="field-input">
          <option value="reviewing">reviewing</option>
          <option value="accepted">accepted</option>
          <option value="closed">closed</option>
          <option value="rejected">rejected</option>
        </select>
        <input name="resolution" className="field-input" placeholder="Resolution optional" />
        <input name="compensation" className="field-input" placeholder="Compensation optional" />
        <button className="btn-coral btn-coral-sm">Claim aktualisieren</button>
      </OperationForm>
    );
  }

  if (operation.operation_type && operation.amount_cents) {
    return <span className="muted text-xs">{formatPreis(operation.amount_cents / 100, currency(operation.waehrung))}</span>;
  }
  return <span className="muted text-xs">Detailseite öffnen</span>;
}

function parseOperationId(operationId: string): { kind: string; resourceId?: string; provider?: string; eventId?: string } {
  if (operationId.startsWith("webhook-attention:")) {
    const rest = operationId.slice("webhook-attention:".length);
    const idx = rest.indexOf(":");
    if (idx === -1) return { kind: "webhook", eventId: rest };
    return { kind: "webhook", provider: rest.slice(0, idx), eventId: rest.slice(idx + 1) };
  }
  const idx = operationId.indexOf(":");
  if (idx === -1) return { kind: operationId };
  return { kind: operationId.slice(0, idx), resourceId: operationId.slice(idx + 1) };
}

function currency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}
