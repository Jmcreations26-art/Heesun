// @ts-nocheck
// Supabase Edge Function: Save Enquiry + Send Email (Resend) + Send WhatsApp (Meta Cloud API)
// Deploy: supabase functions deploy send-enquiry
// Secrets:
//   supabase secrets set RESEND_API_KEY=re_...
//   supabase secrets set RESEND_FROM_EMAIL="HEE SUN <noreply@yourdomain.com>"
//   supabase secrets set WHATSAPP_TOKEN=EAAG...
//   supabase secrets set WHATSAPP_PHONE_NUMBER_ID=123456789...

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }

  try {
    const body = await req.json();
    const name = String(body?.name || "").trim();
    const phone = String(body?.phone || "").trim();
    const email = String(body?.email || "").trim();
    const message = String(body?.message || "").trim();

    if (name.length < 2 || !/^[0-9+\-\s()]{7,20}$/.test(phone) || !email.includes("@") || message.length < 10) {
      return new Response(JSON.stringify({ ok: false, error: "Invalid enquiry details." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: inserted, error: dbErr } = await adminClient
      .from("enquiries")
      .insert({ name, phone, email, message, status: "new" })
      .select("id")
      .single();

    if (dbErr) throw dbErr;

    let emailSent = false;
    let whatsappSent = false;

    const resendKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "HEE SUN <onboarding@resend.dev>";
    const ownerEmail = Deno.env.get("OWNER_ENQUIRY_EMAIL") || "swelee45@gmail.com";

    if (resendKey) {
      const emailRes = await fetchWithTimeout("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [ownerEmail],
          reply_to: email,
          subject: `New HEE SUN Enquiry from ${name}`,
          text: `Name: ${name}\nPhone: ${phone}\nEmail: ${email}\n\nMessage:\n${message}`
        })
      });
      emailSent = emailRes.ok;
    }

    const waToken = Deno.env.get("WHATSAPP_TOKEN");
    const waPhoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
    const ownerWa = Deno.env.get("OWNER_WHATSAPP_NUMBER") || "919444729298";

    if (waToken && waPhoneId) {
      const waRes = await fetchWithTimeout(
        `https://graph.facebook.com/v20.0/${waPhoneId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${waToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: ownerWa,
            type: "text",
            text: {
              body: `New HEE SUN Enquiry\nName: ${name}\nPhone: ${phone}\nEmail: ${email}\nMessage: ${message}`
            }
          })
        }
      );
      whatsappSent = waRes.ok;
    }

    return new Response(
      JSON.stringify({ ok: true, id: inserted.id, emailSent, whatsappSent }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
