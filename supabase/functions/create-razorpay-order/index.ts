// @ts-nocheck
// Supabase Edge Function: Create Razorpay Order from Server-Verified Cart
// Deploy: npx supabase functions deploy create-razorpay-order
// Secrets: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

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
    const rzpKeyId = Deno.env.get("RAZORPAY_KEY_ID");
    const rzpKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET");

    if (!rzpKeyId || !rzpKeySecret) {
      return new Response(JSON.stringify({ ok: false, error: "Razorpay secrets not configured on server." }), {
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
    const { data: orderResult, error: rpcErr } = await userClient.rpc("place_heesun_order", {
      p_full_name: String(body?.full_name || ""),
      p_email: String(body?.email || ""),
      p_phone: String(body?.phone || ""),
      p_pincode: String(body?.pincode || ""),
      p_delivery_address: String(body?.delivery_address || ""),
      p_payment_method: "online",
      p_idempotency_key: body?.idempotency_key ? String(body.idempotency_key) : null
    });

    if (rpcErr || !orderResult?.order_id) {
      return new Response(JSON.stringify({ ok: false, error: rpcErr?.message || "Could not create order" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const amountPaise = Math.round(Number(orderResult.total_amount) * 100);
    const basicAuth = btoa(`${rzpKeyId}:${rzpKeySecret}`);

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: orderResult.order_number,
        notes: {
          heesun_order_id: orderResult.order_id,
          heesun_order_number: orderResult.order_number
        }
      })
    });

    const rzpData = await rzpRes.json();
    if (!rzpRes.ok || !rzpData?.id) {
      return new Response(JSON.stringify({ ok: false, error: rzpData?.error?.description || "Razorpay order creation failed" }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    await adminClient
      .from("orders")
      .update({ payment_gateway: "razorpay", payment_ref: rzpData.id })
      .eq("id", orderResult.order_id);

    return new Response(
      JSON.stringify({
        ok: true,
        key_id: rzpKeyId,
        razorpay_order_id: rzpData.id,
        amount_paise: amountPaise,
        currency: "INR",
        order_id: orderResult.order_id,
        order_number: orderResult.order_number,
        total_amount: orderResult.total_amount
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
