// @ts-nocheck
// Supabase Edge Function: Background Order Confirmation Email (Deno)
// Deploy with: supabase functions deploy order-confirmation-email
// Set secret:  supabase secrets set RESEND_API_KEY=re_...

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" }
    });
  }

  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  if (!resendApiKey) {
    return new Response(
      JSON.stringify({ ok: false, error: "RESEND_API_KEY not configured" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const payload = await req.json();
    const record = payload?.record ?? payload;
    const toEmail = String(record?.email || "").trim();
    const orderNumber = String(record?.order_number || "");
    const totalAmount = Number(record?.total_amount || 0);

    if (!toEmail || !orderNumber) {
      return new Response(
        JSON.stringify({ ok: false, error: "Missing email or order_number" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: "HEE SUN <orders@heesun.in>",
        to: [toEmail],
        subject: `HEE SUN Order Confirmed — ${orderNumber}`,
        text: `Thank you for your HEE SUN order (${orderNumber}).\nTotal: Rs ${totalAmount}/-\n\nWe will notify you when your order ships.\nContact: heesun.info@gmail.com | +91 94447 29298`
      })
    });
    clearTimeout(timer);

    if (!emailRes.ok) {
      const errText = await emailRes.text();
      return new Response(JSON.stringify({ ok: false, error: errText }), {
        status: 502,
        headers: { "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
