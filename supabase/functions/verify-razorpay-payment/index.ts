// @ts-nocheck
// Supabase Edge Function: Verify Razorpay Signature + Mark Paid + Send WhatsApp to Owner & Customer
// Deploy: npx supabase functions deploy verify-razorpay-payment
// Secrets: RAZORPAY_KEY_SECRET, WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, OWNER_WHATSAPP_NUMBER

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function normalizeIndianPhone(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith("91") && digits.length >= 12) return digits;
  return digits;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sendWhatsAppText(
  waToken: string,
  waPhoneId: string,
  toNumber: string,
  messageBody: string
): Promise<boolean> {
  if (!waToken || !waPhoneId || !toNumber) return false;
  try {
    const res = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${waToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: toNumber,
        type: "text",
        text: { body: messageBody }
      })
    });
    return res.ok;
  } catch {
    return false;
  }
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const rzpKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET");

    if (!rzpKeySecret) {
      return new Response(JSON.stringify({ ok: false, error: "RAZORPAY_KEY_SECRET not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } }
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ ok: false, error: "Authentication required" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const body = await req.json();
    const orderId = String(body?.order_id || "");
    const rzpOrderId = String(body?.razorpay_order_id || "");
    const rzpPaymentId = String(body?.razorpay_payment_id || "");
    const rzpSignature = String(body?.razorpay_signature || "");

    if (!orderId || !rzpOrderId || !rzpPaymentId || !rzpSignature) {
      return new Response(JSON.stringify({ ok: false, error: "Missing payment verification fields" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const expectedSig = await hmacSha256Hex(rzpKeySecret, `${rzpOrderId}|${rzpPaymentId}`);
    if (expectedSig !== rzpSignature) {
      return new Response(JSON.stringify({ ok: false, error: "Invalid payment signature" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: order, error: ordErr } = await adminClient
      .from("orders")
      .select("id, order_number, user_id, full_name, phone, email, delivery_address, pincode, total_amount, order_items(product_name, product_variant, quantity, line_total)")
      .eq("id", orderId)
      .eq("user_id", userData.user.id)
      .single();

    if (ordErr || !order) {
      return new Response(JSON.stringify({ ok: false, error: "Order not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    await adminClient
      .from("orders")
      .update({
        payment_status: "paid",
        order_status: "confirmed",
        payment_ref: rzpPaymentId,
        paid_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq("id", order.id);

    // Clear customer cart after confirmed payment
    await adminClient.from("cart_items").delete().eq("user_id", userData.user.id);

    // Send WhatsApp messages to Owner AND Customer
    const waToken = Deno.env.get("WHATSAPP_TOKEN") || "";
    const waPhoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID") || "";
    const ownerWa = Deno.env.get("OWNER_WHATSAPP_NUMBER") || "919444729298";
    const customerWa = normalizeIndianPhone(order.phone);

    const itemsSummary = (order.order_items || [])
      .map((i: { product_name: string; product_variant: string; quantity: number }) => `${i.product_name} (${i.product_variant}) x ${i.quantity}`)
      .join(", ");

    const ownerMsg =
      `New Paid Order (${order.order_number})\n` +
      `Customer: ${order.full_name} (${order.phone})\n` +
      `Items: ${itemsSummary}\n` +
      `Paid: Rs ${order.total_amount}/- (Razorpay: ${rzpPaymentId})\n` +
      `Address: ${order.delivery_address}, PIN: ${order.pincode}`;

    const customerMsg =
      `Thank you ${order.full_name}! Your HEE SUN order (${order.order_number}) for Rs ${order.total_amount}/- is placed and paid.\n` +
      `Items: ${itemsSummary}\n` +
      `We will notify you once shipped.`;

    const [ownerNotified, customerNotified] = await Promise.all([
      sendWhatsAppText(waToken, waPhoneId, ownerWa, ownerMsg),
      sendWhatsAppText(waToken, waPhoneId, customerWa, customerMsg)
    ]);

    return new Response(
      JSON.stringify({
        ok: true,
        order_id: order.id,
        order_number: order.order_number,
        total_amount: order.total_amount,
        payment_method: "online",
        order_status: "confirmed",
        ownerNotified,
        customerNotified
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
