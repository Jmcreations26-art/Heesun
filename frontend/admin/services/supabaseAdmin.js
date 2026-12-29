import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../../config/supabase.js";

export const ADMIN_PAGES = [
  { id: "dashboard", label: "Dashboard", href: "/admin/index.html" },
  { id: "products", label: "Products", href: "/admin/products.html" },
  { id: "discounts", label: "Discounts", href: "/admin/discounts.html" },
  { id: "orders", label: "Orders", href: "/admin/orders.html" },
  { id: "inventory", label: "Inventory", href: "/admin/inventory.html" },
  { id: "customers", label: "Customers", href: "/admin/customers.html" },
  { id: "analytics", label: "Analytics", href: "/admin/analytics.html" },
  { id: "audit", label: "Audit Log", href: "/admin/audit.html" }
];

export function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
}

export function createAdminSupabase() {
  if (
    !SUPABASE_URL ||
    !SUPABASE_PUBLISHABLE_KEY ||
    SUPABASE_URL.includes("YOUR_PROJECT_REF") ||
    SUPABASE_PUBLISHABLE_KEY.includes("YOUR_SUPABASE")
  ) {
    return null;
  }
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
}

export async function checkAdminSession(supabase) {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const user = data?.session?.user;
  if (!user || user.is_anonymous) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, name, email")
    .eq("id", user.id)
    .maybeSingle();

  if (error || profile?.role !== "admin") return null;
  return { user, profile };
}

export function renderAdminLogin(root, supabase, onSuccess, initialError = "") {
  root.innerHTML = `
    <div class="admin-login-wrap">
      <aside class="admin-login-visual">
        <img src="/assets/scene-collection.jpg" alt="HEE SUN Ayurvedic Collection" />
        <div class="admin-login-visual-copy">
          <span class="admin-eyebrow">OWNER PORTAL · SUPABASE AUTH</span>
          <h1 class="admin-heading" style="font-size:clamp(2.2rem,3.6vw,3.1rem);color:#fff;">HEE SUN Brand &amp; Commerce Console</h1>
          <p style="margin:0;opacity:.9;line-height:1.6;">Data-driven analytics, inventory movements, discounts, orders, and full audit history.</p>
        </div>
      </aside>

      <main class="admin-login-panel">
        <div class="admin-login-card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <img src="/assets/logo.png" alt="HEE SUN" width="36" height="36" style="border-radius:50%;" />
              <strong style="font-family:var(--admin-font-serif);font-size:1.4rem;letter-spacing:.08em;">HEE SUN</strong>
            </div>
            <a href="/" style="font-size:.82rem;color:var(--admin-earth);text-decoration:none;">← Public Site</a>
          </div>

          <h2 class="admin-heading" style="font-size:1.95rem;">Admin Sign In</h2>
          <p style="margin:0;font-size:.88rem;color:var(--admin-earth);">Restricted to accounts with <code>role = 'admin'</code>.</p>

          <form id="adminLoginForm" novalidate style="margin-top:18px;">
            <div class="admin-field">
              <label for="admEmail">Admin Email</label>
              <input type="email" id="admEmail" value="admin@heesun.in" required />
            </div>
            <div class="admin-field">
              <label for="admPass">Password</label>
              <input type="password" id="admPass" placeholder="Enter admin password" required />
            </div>
            <div class="admin-err" id="admLoginErr">${esc(initialError)}</div>
            <button type="submit" class="admin-btn" id="admLoginSubmit" style="width:100%;">Sign In to Admin →</button>
          </form>
        </div>
      </main>
    </div>
  `;

  document.getElementById("adminLoginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("admLoginErr");
    const btn = document.getElementById("admLoginSubmit");
    errEl.textContent = "";

    if (!supabase) {
      errEl.textContent = "Supabase configuration missing.";
      return;
    }

    btn.disabled = true;
    btn.textContent = "Verifying...";

    try {
      const email = document.getElementById("admEmail").value.trim();
      const password = document.getElementById("admPass").value;
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      const session = await checkAdminSession(supabase);
      if (!session) {
        await supabase.auth.signOut();
        errEl.textContent = "Access denied: non-admin account.";
        btn.disabled = false;
        btn.textContent = "Sign In to Admin →";
        return;
      }

      onSuccess(session);
    } catch (err) {
      errEl.textContent = err?.message || "Sign in failed.";
      btn.disabled = false;
      btn.textContent = "Sign In to Admin →";
    }
  });
}

export function renderAdminLoading(root, activeId, title = "Loading...") {
  const skeletonHtml = `
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:18px;color:var(--admin-earth);font-size:.92rem;">
      <span class="admin-spinner" aria-hidden="true"></span>
      <span>Loading ${esc(title)}...</span>
    </div>
    <div class="kpi-grid" style="margin-bottom:20px;">
      <div class="admin-skeleton" style="height:98px;"></div>
      <div class="admin-skeleton" style="height:98px;"></div>
      <div class="admin-skeleton" style="height:98px;"></div>
      <div class="admin-skeleton" style="height:98px;"></div>
    </div>
    <div class="admin-skeleton" style="height:260px;"></div>
  `;
  renderAdminShell(root, activeId, title, skeletonHtml, null, "");
}

export function observeLazySection(element, onVisible) {
  if (!element) return;
  if (!("IntersectionObserver" in window)) {
    onVisible();
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting) {
        io.disconnect();
        onVisible();
      }
    },
    { rootMargin: "120px 0px" }
  );
  io.observe(element);
}

export function renderAdminShell(root, activeId, title, contentHtml, supabase, adminEmail, onRefresh = null) {
  root.innerHTML = `
    <div class="admin-drawer-backdrop" id="adminDrawerBackdrop"></div>
    <div class="admin-shell">
      <aside class="admin-sidebar" id="adminSidebar">
        <div class="admin-brand">
          <img src="/assets/logo.png" alt="HEE SUN" />
          <span class="admin-brand-title">HEE SUN</span>
        </div>
        <nav class="admin-nav" aria-label="Admin Navigation">
          ${ADMIN_PAGES.map((p) => `
            <a href="${p.href}" class="admin-nav-btn ${p.id === activeId ? "is-active" : ""}" style="text-decoration:none;display:block;">${esc(p.label)}</a>
          `).join("")}
        </nav>
        <div style="margin-top:auto;display:grid;gap:8px;">
          <div style="font-size:.74rem;color:rgba(250,246,237,.7);word-break:break-all;">${esc(adminEmail)}</div>
          <button type="button" class="admin-btn admin-btn-outline" id="adminSignOutBtn" style="color:var(--admin-cream);border-color:rgba(250,246,237,.35);">Sign Out</button>
        </div>
      </aside>

      <div class="admin-main">
        <header class="admin-topbar">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <button type="button" class="admin-menu-btn" id="adminMenuBtn" aria-label="Open admin menu" aria-expanded="false">☰</button>
            <h1 class="admin-heading" style="font-size:clamp(1.35rem,3vw,1.75rem);margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(title)}</h1>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
            <button type="button" class="admin-refresh-btn" id="adminRefreshBtn" title="Reload latest data" aria-label="Reload data">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="23 4 23 10 17 10"></polyline>
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
              </svg>
              <span>Refresh</span>
            </button>
            <span class="preview-pill" style="background:#e6f4ea;color:#1a532d;">Supabase Live</span>
            <a href="/products.html" target="_blank" style="font-size:.82rem;color:var(--admin-earth);text-decoration:none;">Storefront ↗</a>
          </div>
        </header>
        <main class="admin-content" id="adminContent">${contentHtml}</main>
      </div>
    </div>
  `;

  const sidebar = document.getElementById("adminSidebar");
  const backdrop = document.getElementById("adminDrawerBackdrop");
  const menuBtn = document.getElementById("adminMenuBtn");
  const closeDrawer = () => {
    sidebar?.classList.remove("is-open");
    backdrop?.classList.remove("is-open");
    menuBtn?.setAttribute("aria-expanded", "false");
  };
  menuBtn?.addEventListener("click", () => {
    const open = sidebar?.classList.toggle("is-open");
    backdrop?.classList.toggle("is-open", open);
    menuBtn.setAttribute("aria-expanded", String(Boolean(open)));
  });
  backdrop?.addEventListener("click", closeDrawer);

  const refreshBtn = document.getElementById("adminRefreshBtn");
  refreshBtn?.addEventListener("click", async () => {
    refreshBtn.classList.add("is-spinning");
    refreshBtn.disabled = true;
    if (typeof onRefresh === "function") {
      try {
        await onRefresh();
      } finally {
        refreshBtn.classList.remove("is-spinning");
        refreshBtn.disabled = false;
      }
    } else {
      window.location.reload();
    }
  });

  document.getElementById("adminSignOutBtn")?.addEventListener("click", async () => {
    await supabase?.auth.signOut().catch(() => {});
    window.location.href = "/admin/index.html";
  });
}
