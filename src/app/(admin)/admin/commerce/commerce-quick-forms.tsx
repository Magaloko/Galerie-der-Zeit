"use client";

import { useActionState } from "react";
import {
  deliveryProfileErstellenAction,
  priceListErstellenAction,
  promotionCampaignErstellenAction,
  salesChannelErstellenAction,
  shippingOptionErstellenAction,
  variantPriceListPreisUpsertAction,
  type CommerceActionState,
} from "./actions";
import type { DeliveryProfile, PriceList, SalesChannel } from "@/lib/db/medusa-commerce";
import type { ProductVariant } from "@/lib/db/product-model";

const initial: CommerceActionState = {};

export function CommerceQuickForms({ channels, priceLists, variants, deliveryProfiles }: { channels: SalesChannel[]; priceLists: PriceList[]; variants: ProductVariant[]; deliveryProfiles: DeliveryProfile[] }) {
  const [channelState, channelAction, channelPending] = useActionState(salesChannelErstellenAction, initial);
  const [priceState, priceAction, pricePending] = useActionState(priceListErstellenAction, initial);
  const [shippingState, shippingAction, shippingPending] = useActionState(shippingOptionErstellenAction, initial);
  const [deliveryProfileState, deliveryProfileAction, deliveryProfilePending] = useActionState(deliveryProfileErstellenAction, initial);
  const [campaignState, campaignAction, campaignPending] = useActionState(promotionCampaignErstellenAction, initial);
  const [variantPriceState, variantPriceAction, variantPricePending] = useActionState(variantPriceListPreisUpsertAction, initial);

  return (
    <div className="grid lg:grid-cols-6 gap-4">
      <form action={channelAction} className="bg-vintage-white border border-vintage-sand p-4 space-y-3">
        <h3 className="font-serif text-lg text-vintage-espresso">Sales Channel</h3>
        <input name="name" required placeholder="Instagram Sales" className="field-input" />
        <input name="handle" required placeholder="instagram" className="field-input" />
        <textarea name="beschreibung" placeholder="Beschreibung" className="field-input min-h-20" />
        <FormMessage state={channelState} />
        <button className="btn-coral btn-coral-sm" disabled={channelPending}>{channelPending ? "..." : "Kanal erstellen"}</button>
      </form>

      <form action={priceAction} className="bg-vintage-white border border-vintage-sand p-4 space-y-3">
        <h3 className="font-serif text-lg text-vintage-espresso">Price List</h3>
        <input name="name" required placeholder="VIP / B2B KZT" className="field-input" />
        <input name="handle" required placeholder="vip-b2b-kzt" className="field-input" />
        <div className="grid grid-cols-2 gap-2">
          <select name="typ" defaultValue="sale" className="field-input">
            <option value="sale">Sale</option>
            <option value="override">Override</option>
            <option value="b2b">B2B</option>
            <option value="campaign">Campaign</option>
          </select>
          <select name="waehrung" defaultValue="KZT" className="field-input">
            <option value="KZT">KZT</option><option value="EUR">EUR</option><option value="USD">USD</option><option value="RUB">RUB</option>
          </select>
        </div>
        <select name="sales_channel_id" defaultValue="" className="field-input">
          <option value="">Alle Kanäle</option>
          {channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input name="customer_group" placeholder="b2b / vip / blank" className="field-input" />
        <FormMessage state={priceState} />
        <button className="btn-coral btn-coral-sm" disabled={pricePending}>{pricePending ? "..." : "Price List erstellen"}</button>
      </form>

      <form action={deliveryProfileAction} className="bg-vintage-white border border-vintage-sand p-4 space-y-3">
        <h3 className="font-serif text-lg text-vintage-espresso">Delivery Profile</h3>
        <input name="name" required placeholder="Physical Goods" className="field-input" />
        <input name="handle" required placeholder="physical-goods" className="field-input" />
        <select name="typ" defaultValue="shipping" className="field-input">
          <option value="shipping">Shipping</option>
          <option value="pickup">Pickup</option>
          <option value="digital">Digital</option>
          <option value="custom">Custom</option>
        </select>
        <input name="provider" placeholder="manual / kazpost / dhl" className="field-input" />
        <FormMessage state={deliveryProfileState} />
        <button className="btn-coral btn-coral-sm" disabled={deliveryProfilePending}>{deliveryProfilePending ? "..." : "Profile erstellen"}</button>
      </form>

      <form action={shippingAction} className="bg-vintage-white border border-vintage-sand p-4 space-y-3">
        <h3 className="font-serif text-lg text-vintage-espresso">Shipping Option</h3>
        <input name="name" required placeholder="Express Алматы" className="field-input" />
        <input name="handle" required placeholder="express-almaty" className="field-input" />
        <div className="grid grid-cols-2 gap-2">
          <input name="preis" required type="number" min="0" step="0.01" placeholder="0" className="field-input" />
          <select name="waehrung" defaultValue="KZT" className="field-input">
            <option value="KZT">KZT</option><option value="EUR">EUR</option><option value="USD">USD</option><option value="RUB">RUB</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input name="land" maxLength={2} placeholder="KZ" className="field-input" />
          <input name="provider" placeholder="rate provider" className="field-input" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input name="fulfillment_provider" placeholder="fulfillment provider" className="field-input" />
          <input name="service_level" placeholder="standard / express" className="field-input" />
        </div>
        <select name="delivery_profile_id" defaultValue="" className="field-input">
          <option value="">Default profile</option>
          {deliveryProfiles.map(dp => <option key={dp.id} value={dp.id}>{dp.name}</option>)}
        </select>
        <label className="flex items-center gap-2 text-xs font-sans text-vintage-dust">
          <input type="checkbox" name="requires_tracking" /> Tracking erforderlich
        </label>
        <select name="sales_channel_id" defaultValue="" className="field-input">
          <option value="">Alle Kanäle</option>
          {channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <FormMessage state={shippingState} />
        <button className="btn-coral btn-coral-sm" disabled={shippingPending}>{shippingPending ? "..." : "Shipping erstellen"}</button>
      </form>

      <form action={campaignAction} className="bg-vintage-white border border-vintage-sand p-4 space-y-3">
        <h3 className="font-serif text-lg text-vintage-espresso">Campaign</h3>
        <input name="name" required placeholder="Summer Sale" className="field-input" />
        <input name="handle" required placeholder="summer-sale" className="field-input" />
        <div className="grid grid-cols-2 gap-2">
          <input name="budget" type="number" min="0" step="0.01" placeholder="Budget" className="field-input" />
          <select name="waehrung" defaultValue="KZT" className="field-input">
            <option value="KZT">KZT</option><option value="EUR">EUR</option><option value="USD">USD</option><option value="RUB">RUB</option>
          </select>
        </div>
        <textarea name="beschreibung" placeholder="Campaign notes" className="field-input min-h-20" />
        <FormMessage state={campaignState} />
        <button className="btn-coral btn-coral-sm" disabled={campaignPending}>{campaignPending ? "..." : "Campaign erstellen"}</button>
      </form>

      <form action={variantPriceAction} className="bg-vintage-white border border-vintage-sand p-4 space-y-3">
        <h3 className="font-serif text-lg text-vintage-espresso">Variant Price</h3>
        <select name="price_list_id" required defaultValue="" className="field-input">
          <option value="" disabled>Price List wählen</option>
          {priceLists.map(pl => <option key={pl.id} value={pl.id}>{pl.name} · {pl.waehrung}</option>)}
        </select>
        <select name="variant_id" required defaultValue="" className="field-input">
          <option value="" disabled>Variant wählen</option>
          {variants.map(v => <option key={v.id} value={v.id}>{v.produkt_name} · {v.title}</option>)}
        </select>
        <div className="grid grid-cols-3 gap-2">
          <input name="amount" required type="number" min="0" step="0.01" placeholder="Preis" className="field-input" />
          <input name="min_quantity" type="number" min="1" placeholder="Min" className="field-input" />
          <input name="max_quantity" type="number" min="1" placeholder="Max" className="field-input" />
        </div>
        <FormMessage state={variantPriceState} />
        <button className="btn-coral btn-coral-sm" disabled={variantPricePending}>{variantPricePending ? "..." : "Variant Preis speichern"}</button>
      </form>
    </div>
  );
}

function FormMessage({ state }: { state: CommerceActionState }) {
  if (state.ok) return <p className="text-xs text-vintage-sage">Gespeichert.</p>;
  if (state.fehler) return <p className="text-xs text-vintage-burgundy">{state.fehler}</p>;
  return null;
}
