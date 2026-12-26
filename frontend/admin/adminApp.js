import { ADMIN_NAV_ITEMS } from "./constants/navigation.js";
import { adminApiClient } from "./services/adminApiClient.js";

/* Uses temporary backend auth (/api/admin/temp-login, temp-session, temp-logout) */
const root = document.getElementById("adminApp");
let activeTab = "dashboard";
let publicProducts = [];

function renderLogin() {
  root.innerHTML = `
    <div class="admin-login-wrap">
      <aside class="admin-login-visual">
        <img src="/assets/scene-collection.jpg" alt="HEE SUN Ayurvedic Collection" />
        <div class="admin-login-visual-copy">
          <span class="admin-eyebrow">OWNER PORTAL · UI/UX PREVIEW</span>
          <h1 class="admin-heading" style="font-size:clamp(2.2rem,3.6vw,3.1rem);color:#fff;">HEE SUN Brand &amp; Formulation Console</h1>
          <p style="margin:0;opacity:.9;line-height:1.6;">Manage products, botanical costing, retail pricing, and sales channels in one botanical workspace.</p>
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
          <p style="margin:0;font-size:.88rem;color:var(--admin-earth);">Temporary preview login for client UI/UX review.</p>

          <div class="demo-cred-box">
            <strong>Temporary Backend Preview Login:</strong><br />
            Verified via <code>POST /api/admin/temp-login</code> (set <code>TEMP_ADMIN_EMAIL</code> / <code>TEMP_ADMIN_PASSWORD</code> in <code>.env</code>, or use default <code>admin@heesun.in</code> / <code>HeeSun@2026</code>).
          </div>

          <form id="adminLoginForm" novalidate>
            <div class="admin-field">
              <label for="admEmail">Username / Email</label>
              <input type="email" id="admEmail" value="admin@heesun.in" required />
            </div>
            <div class="admin-field">
              <label for="admPass">Password</label>
              <input type="password" id="admPass" placeholder="Enter temporary admin password" required />
            </div>
            <div class="admin-err" id="admLoginErr"></div>
            <button type="submit" class="admin-btn" id="admLoginSubmit" style="width:100%;">Enter Admin Preview →</button>
          </form>
        </div>
      </main>
    </div>
  `;

  document.getElementById("adminLoginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("admEmail").value.trim();
    const password = document.getElementById("admPass").value;
    const errEl = document.getElementById("admLoginErr");
    errEl.textContent = "";

    try {
      const res = await fetch("/api/admin/temp-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.ok) {
        renderShell();
      } else {
        errEl.textContent = body?.error?.message || "Invalid admin credentials.";
      }
    } catch {
      errEl.textContent = "Unable to reach backend auth endpoint.";
    }
  });
}

function renderTabBody() {
  switch (activeTab) {
    case "dashboard":
      return `
        <div class="kpi-grid">
          <div class="admin-card"><div class="kpi-label">Public Products</div><div class="kpi-value">${publicProducts.length || 3}</div></div>
          <div class="admin-card"><div class="kpi-label">Cataloged Botanicals</div><div class="kpi-value">24</div></div>
          <div class="admin-card"><div class="kpi-label">Undisclosed Secret Blends</div><div class="kpi-value">2</div></div>
          <div class="admin-card"><div class="kpi-label">API Status</div><div class="kpi-value" style="font-size:1.45rem;">Healthy</div></div>
        </div>
        <div class="admin-card">
          <h3 class="admin-heading" style="font-size:1.5rem;margin-bottom:10px;">Client UI/UX Review Summary</h3>
          <p style="margin:0 0 14px;line-height:1.65;">Use the left navigation to preview all 8 planned owner modules: <strong>Products</strong>, <strong>Ingredients</strong>, <strong>Price Analysis</strong>, <strong>Sales</strong>, <strong>Suppliers</strong>, <strong>Reports</strong>, and <strong>Settings</strong>. Financial figures in Price Analysis are interactive preview inputs—no live database is connected in this preview.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="admin-btn js-go-tab" data-tab="products">View Products</button>
            <button type="button" class="admin-btn admin-btn-outline js-go-tab" data-tab="price-analysis">Try Price Analysis Calculator</button>
          </div>
        </div>
      `;

    case "products":
      return `
        <div class="admin-card">
          <h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:14px;">HEE SUN Product Catalog (Synced from /api/public/products)</h3>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead><tr><th>Product</th><th>Category</th><th>Secret Blend</th><th>Status</th><th>Public View</th></tr></thead>
              <tbody>
                ${(publicProducts.length ? publicProducts : [
                  { name: "HEE SUN Herbal Hair Oil", category: "Hair Oil", secretBlendNote: "22+ undisclosed secret botanical ingredients", slug: "oil" },
                  { name: "HEE SUN Herbal Shikakai Powder", category: "Herbal Hair Wash", secretBlendNote: "24+ undisclosed secret botanical ingredients", slug: "powder" },
                  { name: "HEE SUN Herbal Shikakai Shampoo", category: "Herbal Shampoo", secretBlendNote: "24+ undisclosed secret botanical ingredients", slug: "shampoo" }
                ]).map((p) => `
                  <tr>
                    <td><strong>${p.name}</strong></td>
                    <td>${p.category}</td>
                    <td>${p.secretBlendNote}</td>
                    <td><span class="status-badge">Published</span></td>
                    <td><a href="/product.html?item=${p.slug}" target="_blank" style="color:var(--admin-forest);font-weight:600;">Open ↗</a></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;

    case "ingredients":
      return `
        <div class="admin-card">
          <h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:10px;">Botanical Inventory &amp; Secret Blend Protection</h3>
          <p style="margin:0 0 16px;color:var(--admin-earth);">24 public botanicals are active. Secret herbs (+22 in Hair Oil, +24 in Shikakai) are flagged as undisclosed and excluded from public APIs.</p>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead><tr><th>Botanical</th><th>Used In</th><th>Visibility</th></tr></thead>
              <tbody>
                <tr><td>Coconut Check Oil</td><td>Herbal Hair Oil</td><td><span class="status-badge">Public</span></td></tr>
                <tr><td>Shikakai Pods</td><td>Shikakai Powder, Shikakai Shampoo</td><td><span class="status-badge">Public</span></td></tr>
                <tr><td>Amla, Hibiscus, Neem, Paneer Rose</td><td>All 3 Formulations</td><td><span class="status-badge">Public</span></td></tr>
                <tr><td>22+ / 24+ Secret Botanicals</td><td>All 3 Formulations</td><td><span class="status-badge" style="background:rgba(121,88,59,.15);color:var(--admin-earth);">Undisclosed</span></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      `;

    case "price-analysis":
      return `
        <div class="calc-grid">
          <div class="admin-card">
            <h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:14px;">Interactive Cost &amp; Margin Preview</h3>
            <div class="admin-field">
              <label for="calcProd">Product</label>
              <select id="calcProd">
                <option>HEE SUN Herbal Hair Oil</option>
                <option>HEE SUN Herbal Shikakai Powder</option>
                <option>HEE SUN Herbal Shikakai Shampoo</option>
              </select>
            </div>
            <div class="admin-field">
              <label for="calcHerb">Raw Botanical Cost (₹)</label>
              <input type="number" id="calcHerb" value="120" min="0" />
            </div>
            <div class="admin-field">
              <label for="calcPack">Packaging &amp; Label Cost (₹)</label>
              <input type="number" id="calcPack" value="45" min="0" />
            </div>
            <div class="admin-field">
              <label for="calcTarget">Target Margin (%)</label>
              <input type="number" id="calcTarget" value="40" min="0" max="90" />
            </div>
          </div>

          <div class="admin-card" style="display:flex;flex-direction:column;justify-content:center;gap:14px;">
            <span class="preview-pill" style="align-self:flex-start;">UI/UX Preview Calculation</span>
            <div><div class="kpi-label">Total Unit Cost</div><div class="kpi-value" id="outCost">₹165</div></div>
            <div><div class="kpi-label">Suggested Retail Price</div><div class="kpi-value" id="outPrice">₹275</div></div>
            <div><div class="kpi-label">Estimated Gross Profit / Unit</div><div class="kpi-value" id="outProfit">₹110</div></div>
          </div>
        </div>
      `;

    case "sales":
      return `
        <div class="admin-card">
          <h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:10px;">Sales &amp; Enquiry Channels (Stage 2+ Preview)</h3>
          <p style="margin:0 0 16px;color:var(--admin-earth);">Ready to connect WhatsApp enquiries, direct orders, and external marketplace channels once approved.</p>
          <div class="kpi-grid">
            <div class="admin-card"><div class="kpi-label">Website Enquiries</div><div class="kpi-value" style="font-size:1.4rem;">Ready</div></div>
            <div class="admin-card"><div class="kpi-label">WhatsApp Channel</div><div class="kpi-value" style="font-size:1.4rem;">Pending Link</div></div>
            <div class="admin-card"><div class="kpi-label">External Sync</div><div class="kpi-value" style="font-size:1.4rem;">Stage 2+</div></div>
          </div>
        </div>
      `;

    case "suppliers":
      return `
        <div class="admin-card">
          <h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:12px;">Suppliers Directory (Layout Preview)</h3>
          <p style="margin:0;color:var(--admin-earth);">Dedicated supplier records for botanical farms, cold-pressed oils, amber/green glass bottles, and kraft stand-up pouches will connect here in Stage 2.</p>
        </div>
      `;

    case "reports":
      return `
        <div class="admin-card">
          <h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:12px;">Business Reports (Layout Preview)</h3>
          <p style="margin:0;color:var(--admin-earth);">Planned exports: Monthly Batch Costing Summary, Botanical Stock Usage, and Price History Audit Logs.</p>
        </div>
      `;

    case "settings":
      return `
        <div class="admin-card">
          <h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:12px;">Workspace Settings (Layout Preview)</h3>
          <p style="margin:0;color:var(--admin-earth);">Brand Name: <strong>HEE SUN</strong> · Currency: <strong>INR (₹)</strong> · Auth Mode: <strong>Temporary Client-Review Preview</strong>.</p>
        </div>
      `;
  }
}

function wireTabEvents() {
  document.querySelectorAll(".js-go-tab").forEach((b) => {
    b.addEventListener("click", () => {
      activeTab = b.dataset.tab;
      renderShell();
    });
  });

  if (activeTab === "price-analysis") {
    const herb = document.getElementById("calcHerb");
    const pack = document.getElementById("calcPack");
    const margin = document.getElementById("calcTarget");
    const updateCalc = () => {
      const c = Math.max(0, Number(herb.value) || 0) + Math.max(0, Number(pack.value) || 0);
      const m = Math.min(90, Math.max(0, Number(margin.value) || 0)) / 100;
      const price = m < 1 ? Math.round(c / (1 - m)) : c;
      document.getElementById("outCost").textContent = `₹${c}`;
      document.getElementById("outPrice").textContent = `₹${price}`;
      document.getElementById("outProfit").textContent = `₹${Math.max(0, price - c)}`;
    };
    [herb, pack, margin].forEach((el) => el?.addEventListener("input", updateCalc));
  }
}

function renderShell() {
  const activeMeta = ADMIN_NAV_ITEMS.find((i) => i.id === activeTab) || ADMIN_NAV_ITEMS[0];
  root.innerHTML = `
    <div class="admin-drawer-backdrop" id="adminDrawerBackdrop"></div>
    <div class="admin-shell">
      <aside class="admin-sidebar" id="adminSidebar">
        <div class="admin-brand">
          <img src="/assets/logo.png" alt="HEE SUN" />
          <span class="admin-brand-title">HEE SUN</span>
        </div>
        <nav class="admin-nav" aria-label="Admin Navigation">
          ${ADMIN_NAV_ITEMS.map((item) => `
            <button type="button" class="admin-nav-btn ${item.id === activeTab ? "is-active" : ""}" data-nav="${item.id}">${item.label}</button>
          `).join("")}
        </nav>
        <button type="button" class="admin-btn admin-btn-outline" id="adminSignOutBtn" style="color:var(--admin-cream);border-color:rgba(250,246,237,.35);">Sign Out</button>
      </aside>

      <div class="admin-main">
        <header class="admin-topbar">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <button type="button" class="admin-menu-btn" id="adminMenuBtn" aria-label="Open admin menu" aria-expanded="false">☰</button>
            <h1 class="admin-heading" style="font-size:clamp(1.35rem,3vw,1.75rem);margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${activeMeta.label}</h1>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
            <span class="preview-pill">Preview</span>
            <a href="/" style="font-size:.82rem;color:var(--admin-earth);text-decoration:none;">Public ↗</a>
          </div>
        </header>
        <main class="admin-content" id="adminContent">${renderTabBody()}</main>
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

  document.querySelectorAll(".admin-nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = btn.dataset.nav;
      closeDrawer();
      renderShell();
    });
  });

  document.getElementById("adminSignOutBtn")?.addEventListener("click", async () => {
    await fetch("/api/admin/temp-logout", { method: "POST" }).catch(() => {});
    renderLogin();
  });

  wireTabEvents();
}

async function boot() {
  try {
    const res = await adminApiClient.getHealth();
    if (res.ok) {
      const prodRes = await fetch("/api/public/products").then((r) => r.json()).catch(() => null);
      if (prodRes?.ok && Array.isArray(prodRes.data)) {
        publicProducts = prodRes.data;
      }
    }
  } catch {
    // Graceful offline preview fallback
  }

  try {
    const sessRes = await fetch("/api/admin/temp-session");
    if (sessRes.ok) {
      renderShell();
      return;
    }
  } catch {
    // Fallback to login screen
  }
  renderLogin();
}

boot();
