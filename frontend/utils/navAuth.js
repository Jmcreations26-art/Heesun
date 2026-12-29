import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../config/supabase.js";

async function syncNavbarAuth() {
  if (
    !SUPABASE_URL ||
    !SUPABASE_PUBLISHABLE_KEY ||
    SUPABASE_URL.includes("YOUR_PROJECT_REF") ||
    SUPABASE_PUBLISHABLE_KEY.includes("YOUR_SUPABASE")
  ) {
    return;
  }

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    const { data } = await supabase.auth.getSession();
    const user = data?.session?.user;
    if (!user || user.is_anonymous) return;

    const displayName =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      (user.email ? user.email.split("@")[0] : "Profile");

    const desktopAuth =
      document.getElementById("headerAuthLink") ||
      document.querySelector('.header-actions a[href="auth.html"]');

    if (desktopAuth) {
      desktopAuth.href = "profile.html";
      desktopAuth.textContent = displayName;

      const actions = desktopAuth.parentElement;
      if (actions && !actions.querySelector('a[href="cart.html"]')) {
        const cartLink = document.createElement("a");
        cartLink.href = "cart.html";
        cartLink.className = "nav-link";
        cartLink.style.marginRight = "6px";
        cartLink.textContent = "Cart";
        actions.insertBefore(cartLink, desktopAuth);
      }
    }

    const mobileAuth =
      document.getElementById("mobileAuthLink") ||
      document.querySelector('.mobile-nav-links a[href="auth.html"]');

    if (mobileAuth) {
      mobileAuth.href = "profile.html";
      mobileAuth.textContent = `My Account (${displayName})`;

      const mobileNav = mobileAuth.parentElement;
      if (mobileNav && !mobileNav.querySelector('a[href="cart.html"]')) {
        const mCart = document.createElement("a");
        mCart.href = "cart.html";
        mCart.className = "mobile-nav-link";
        mCart.textContent = "Cart";
        mobileNav.insertBefore(mCart, mobileAuth);
      }
    }
  } catch {
    // Fail silently so guest navbar remains intact
  }
}

function injectFloatingWhatsApp() {
  if (document.querySelector(".floating-wa-btn")) return;
  const link = document.createElement("a");
  link.href = "https://wa.me/919444729298";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.className = "floating-wa-btn";
  link.setAttribute("aria-label", "Chat with HEE SUN on WhatsApp");
  link.innerHTML = `<svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.47 0 .11 5.36.11 11.95c0 2.1.55 4.16 1.6 5.97L0 24l6.26-1.64a11.9 11.9 0 0 0 5.8 1.48h.01c6.59 0 11.95-5.36 11.95-11.95 0-3.19-1.24-6.19-3.5-8.41zm-8.46 18.35h-.01a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.71.97.99-3.62-.23-.37a9.89 9.89 0 0 1-1.52-5.27c0-5.47 4.45-9.92 9.93-9.92 2.65 0 5.14 1.03 7.01 2.91a9.85 9.85 0 0 1 2.91 7.01c0 5.47-4.45 9.92-9.92 9.92zm5.44-7.43c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z"/></svg>`;
  document.body.appendChild(link);
}

injectFloatingWhatsApp();
syncNavbarAuth();
