import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../config/supabase.js";
import { getEffectivePrice } from "../utils/pricing.js";
import { ADMIN_NAV_ITEMS } from "./constants/navigation.js";

const root = document.getElementById("adminApp");
let activeTab = "dashboard";
let supabase = null;
let currentAdminUser = null;
let liveProducts = [];
let liveCostsMap = new Map();
let liveOrders = [];
let realtimeChannel = null;
let statusBanner = "";

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function hasValidConfig() {
  return (
    SUPABASE_URL &&
    SUPABASE_PUBLISHABLE_KEY &&
    !SUPABASE_URL.includes("YOUR_PROJECT_REF") &&
    !SUPABASE_PUBLISHABLE_KEY.includes("YOUR_SUPABASE")
  );
}

async function verifyAdminRole(userId) {
  const { data, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.role === "admin";
}

async function fetchAdminData() {
  const [prodRes, costRes, orderRes] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, variant, price, discount_type, discount_value, stock, image_url, active, created_at")
      .order("created_at", { ascending: true }),
    supabase
      .from("product_costs")
      .select("product_id, cost_price, packaging_cost"),
    supabase
      .from("orders")
      .select("id, order_number, full_name, email, phone, pincode, delivery_address, payment_method, payment_status, order_status, subtotal, delivery_charge, total_amount, created_at, order_items(product_name, product_variant, quantity, unit_price, line_total)")
      .order("created_at", { ascending: false })
  ]);

  if (prodRes.error) throw prodRes.error;
  liveProducts = prodRes.data || [];

  liveCostsMap = new Map();
  if (!costRes.error && Array.isArray(costRes.data)) {
    for (const c of costRes.data) {
      liveCostsMap.set(c.product_id, c);
    }
  }

  if (!orderRes.error && Array.isArray(orderRes.data)) {
    liveOrders = orderRes.data;
  }
}

function startRealtime() {
  if (realtimeChannel || !supabase) return;
  realtimeChannel = supabase
    .channel("admin-live-sync")
    .on("postgres_changes", { event: "*", schema: "public", table: "products" }, async () => {
      await fetchAdminData();
      statusBanner = "Live sync: Products updated.";
      renderShell();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, async () => {
      await fetchAdminData();
      statusBanner = "Live sync: New/updated customer order received.";
      renderShell();
    })
    .subscribe();
}

function renderLogin(errorMsg = "") {
  root.innerHTML = `
    <div class="admin-login-wrap">
      <aside class="admin-login-visual">
        <img src="/assets/scene-collection.jpg" alt="HEE SUN Ayurvedic Collection" />
        <div class="admin-login-visual-copy">
          <span class="admin-eyebrow">OWNER PORTAL · LIVE SUPABASE</span>
          <h1 class="admin-heading" style="font-size:clamp(2.2rem,3.6vw,3.1rem);color:#fff;">HEE SUN Brand &amp; Commerce Console</h1>
          <p style="margin:0;opacity:.9;line-height:1.6;">Manage live products, stock, discounts, private margin costing, and real-time customer orders.</p>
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
          <p style="margin:0;font-size:.88rem;color:var(--admin-earth);">Sign in with your Supabase Admin account.</p>

          <div class="demo-cred-box">
            <strong>Setup Note:</strong> Create an admin user in <code>Supabase Auth → Users</code>, run <code>supabase/admin_realtime_schema.sql</code>, and promote that user to <code>role = 'admin'</code> in <code>public.profiles</code>.
          </div>

          <form id="adminLoginForm" novalidate>
            <div class="admin-field">
              <label for="admEmail">Admin Email</label>
              <input type="email" id="admEmail" value="admin@heesun.in" required />
            </div>
            <div class="admin-field">
              <label for="admPass">Password</label>
              <input type="password" id="admPass" placeholder="Enter your Supabase admin password" required />
            </div>
            <div class="admin-err" id="admLoginErr">${esc(errorMsg)}</div>
            <button type="submit" class="admin-btn" id="admLoginSubmit" style="width:100%;">Sign In to Live Console →</button>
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
    const submitBtn = document.getElementById("admLoginSubmit");
    errEl.textContent = "";

    if (!supabase) {
      errEl.textContent = "Supabase configuration missing.";
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Signing in...";

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      const isAdmin = await verifyAdminRole(data.user.id);
      if (!isAdmin) {
        await supabase.auth.signOut();
        errEl.textContent = "Access denied: this account is not marked as role = 'admin' in public.profiles.";
        submitBtn.disabled = false;
        submitBtn.textContent = "Sign In to Live Console →";
        return;
      }

      currentAdminUser = data.user;
      await fetchAdminData();
      startRealtime();
      renderShell();
    } catch (err) {
      errEl.textContent = err?.message || "Invalid admin credentials.";
      submitBtn.disabled = false;
      submitBtn.textContent = "Sign In to Live Console →";
    }
  });
}

function renderTabBody() {
  const totalStock = liveProducts.reduce((s, p) => s + Number(p.stock || 0), 0);
  const totalRevenue = liveOrders
    .filter((o) => o.order_status !== "cancelled")
    .reduce((s, o) => s + Number(o.total_amount || 0), 0);

  switch (activeTab) {
    case "dashboard":
      return `
        <div class="kpi-grid">
          <div class="admin-card"><div class="kpi-label">Active Products</div><div class="kpi-value">${liveProducts.filter((p) => p.active).length} / ${liveProducts.length}</div></div>
          <div class="admin-card"><div class="kpi-label">Total Stock Units</div><div class="kpi-value">${totalStock}</div></div>
          <div class="admin-card"><div class="kpi-label">Customer Orders</div><div class="kpi-value">${liveOrders.length}</div></div>
          <div class="admin-card"><div class="kpi-label">Order Revenue</div><div class="kpi-value">₹${totalRevenue}</div></div>
        </div>
        <div class="admin-card">
          <h3 class="admin-heading" style="font-size:1.5rem;margin-bottom:10px;">Live Storefront &amp; Order Sync</h3>
          <p style="margin:0 0 14px;line-height:1.65;">Connected to Supabase Realtime. Price, stock, and discount edits in <strong>Products</strong> push live to <code>products.html</code> and <code>cart.html</code>. New customer orders appear automatically under <strong>Sales</strong>.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="admin-btn js-go-tab" data-tab="products">Manage Products &amp; Discounts</button>
            <button type="button" class="admin-btn admin-btn-outline js-go-tab" data-tab="sales">View Customer Orders (${liveOrders.length})</button>
          </div>
        </div>
      `;

    case "products":
      return `
        <div class="admin-card" style="margin-bottom:20px;">
          <h3 class="admin-heading" style="font-size:1.45rem;margin-bottom:12px;">Add New Product</h3>
          <form id="addProductForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;align-items:end;">
            <div class="admin-field" style="margin:0;"><label for="newName">Name *</label><input id="newName" required placeholder="e.g. Neem Hair Serum" /></div>
            <div class="admin-field" style="margin:0;"><label for="newVariant">Variant *</label><input id="newVariant" required placeholder="e.g. 100 ml" /></div>
            <div class="admin-field" style="margin:0;"><label for="newPrice">Price (₹) *</label><input id="newPrice" type="number" min="0" required value="350" /></div>
            <div class="admin-field" style="margin:0;"><label for="newStock">Stock *</label><input id="newStock" type="number" min="0" required value="50" /></div>
            <div class="admin-field" style="margin:0;">
              <label for="newDiscType">Discount</label>
              <select id="newDiscType">
                <option value="none">None</option>
                <option value="percent">% Off</option>
                <option value="flat">Flat ₹ Off</option>
              </select>
            </div>
            <div class="admin-field" style="margin:0;"><label for="newDiscVal">Discount Value</label><input id="newDiscVal" type="number" min="0" value="0" /></div>
            <div class="admin-field" style="margin:0;"><label for="newImg">Image Path / URL</label><input id="newImg" value="assets/hair-oil.png" /></div>
            <button type="submit" class="admin-btn">+ Add Product</button>
          </form>
          <div class="admin-err" id="addProdMsg" style="margin-top:8px;"></div>
        </div>

        <div class="admin-card">
          <h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:14px;">Live Products, Stock &amp; Discounts</h3>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Variant</th>
                  <th>Base ₹</th>
                  <th>Discount</th>
                  <th>Final ₹</th>
                  <th>Stock</th>
                  <th>Active</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${liveProducts.map((p) => `
                  <tr data-pid="${esc(p.id)}">
                    <td><strong>${esc(p.name)}</strong></td>
                    <td>${esc(p.variant)}</td>
                    <td><input type="number" min="0" class="js-p-price" value="${Number(p.price)}" style="width:86px;padding:6px;border:1px solid #d5cbb8;border-radius:8px;" /></td>
                    <td style="white-space:nowrap;">
                      <select class="js-p-dtype" style="padding:6px;border:1px solid #d5cbb8;border-radius:8px;">
                        <option value="none" ${p.discount_type === "none" ? "selected" : ""}>None</option>
                        <option value="percent" ${p.discount_type === "percent" ? "selected" : ""}>%</option>
                        <option value="flat" ${p.discount_type === "flat" ? "selected" : ""}>₹</option>
                      </select>
                      <input type="number" min="0" class="js-p-dval" value="${Number(p.discount_value || 0)}" style="width:68px;padding:6px;border:1px solid #d5cbb8;border-radius:8px;" />
                    </td>
                    <td><strong>₹${getEffectivePrice(p)}</strong></td>
                    <td><input type="number" min="0" class="js-p-stock" value="${Number(p.stock)}" style="width:74px;padding:6px;border:1px solid #d5cbb8;border-radius:8px;" /></td>
                    <td><input type="checkbox" class="js-p-active" ${p.active ? "checked" : ""} aria-label="Active status for ${esc(p.name)}" /></td>
                    <td><button type="button" class="admin-btn js-save-prod" style="padding:7px 14px;font-size:.8rem;">Save</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;

    case "price-analysis": {
      const first = liveProducts[0];
      const costRow = first ? liveCostsMap.get(first.id) : null;
      return `
        <div class="calc-grid">
          <div class="admin-card">
            <h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:14px;">Live Cost, Discount &amp; Margin Analysis</h3>
            <div class="admin-field">
              <label for="calcProd">Product</label>
              <select id="calcProd">
                ${liveProducts.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.variant)})</option>`).join("")}
              </select>
            </div>
            <div class="admin-field">
              <label for="calcHerb">Raw Botanical &amp; Batch Cost (₹)</label>
              <input type="number" id="calcHerb" value="${Number(costRow?.cost_price ?? 120)}" min="0" />
            </div>
            <div class="admin-field">
              <label for="calcPack">Packaging &amp; Label Cost (₹)</label>
              <input type="number" id="calcPack" value="${Number(costRow?.packaging_cost ?? 45)}" min="0" />
            </div>
            <button type="button" class="admin-btn" id="saveCostBtn" style="margin-top:8px;">Save Costing to Supabase</button>
            <div id="costSaveMsg" style="font-size:.84rem;margin-top:8px;color:var(--admin-forest);"></div>
          </div>

          <div class="admin-card" style="display:flex;flex-direction:column;justify-content:center;gap:14px;">
            <span class="preview-pill" style="align-self:flex-start;">Live Database Pricing</span>
            <div><div class="kpi-label">Total Unit Cost</div><div class="kpi-value" id="outCost">₹0</div></div>
            <div><div class="kpi-label">Effective Selling Price (After Discount)</div><div class="kpi-value" id="outPrice">₹0</div></div>
            <div><div class="kpi-label">Net Gross Profit / Unit</div><div class="kpi-value" id="outProfit">₹0</div></div>
            <div><div class="kpi-label">Net Margin</div><div class="kpi-value" id="outMargin" style="font-size:1.4rem;">0%</div></div>
          </div>
        </div>
      `;
    }

    case "sales":
      return `
        <div class="admin-card">
          <h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:14px;">Live Customer Orders &amp; Delivery Details</h3>
          ${liveOrders.length === 0 ? `<p style="margin:0;color:var(--admin-earth);">No orders placed yet. Orders from <code>checkout.html</code> will appear here in real time.</p>` : `
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer &amp; Contact</th>
                  <th>Delivery Address</th>
                  <th>Items</th>
                  <th>Payment</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${liveOrders.map((o) => `
                  <tr data-oid="${esc(o.id)}">
                    <td><strong>${esc(o.order_number)}</strong><br /><span style="font-size:.76rem;color:var(--admin-earth);">${new Date(o.created_at).toLocaleString()}</span></td>
                    <td>
                      <strong>${esc(o.full_name)}</strong><br />
                      <span>${esc(o.phone)}</span><br />
                      <span style="font-size:.78rem;color:var(--admin-earth);">${esc(o.email)}</span>
                    </td>
                    <td style="max-width:220px;font-size:.84rem;">${esc(o.delivery_address)}<br /><strong>PIN: ${esc(o.pincode)}</strong></td>
                    <td style="font-size:.84rem;">
                      ${(o.order_items || []).map((it) => `${esc(it.product_name)} (${esc(it.product_variant)}) × ${Number(it.quantity)}`).join("<br />")}
                    </td>
                    <td style="text-transform:uppercase;font-size:.8rem;">${esc(o.payment_method)}<br /><span style="color:var(--admin-earth);">${esc(o.payment_status)}</span></td>
                    <td><strong>₹${Number(o.total_amount)}</strong></td>
                    <td>
                      <select class="js-order-status" style="padding:6px;border:1px solid #d5cbb8;border-radius:8px;">
                        ${["placed", "confirmed", "shipped", "delivered", "cancelled"].map((st) => `
                          <option value="${st}" ${o.order_status === st ? "selected" : ""}>${st}</option>
                        `).join("")}
                      </select>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>`}
        </div>
      `;

    case "ingredients":
      return `
        <div class="admin-card">
          <h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:10px;">Botanical Inventory &amp; Secret Blend Protection</h3>
          <p style="margin:0;color:var(--admin-earth);">24 public botanicals are active on the client library. Secret blends (+22 in Hair Oil, +24 in Shikakai) remain undisclosed.</p>
        </div>
      `;

    case "suppliers":
      return `<div class="admin-card"><h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:12px;">Suppliers Directory</h3><p style="margin:0;color:var(--admin-earth);">Supplier records for botanical farms and packaging vendors.</p></div>`;

    case "reports":
      return `<div class="admin-card"><h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:12px;">Business Reports</h3><p style="margin:0;color:var(--admin-earth);">Total Orders: <strong>${liveOrders.length}</strong> · Gross Revenue: <strong>₹${totalRevenue}</strong>.</p></div>`;

    case "settings":
      return `<div class="admin-card"><h3 class="admin-heading" style="font-size:1.55rem;margin-bottom:12px;">Workspace Settings</h3><p style="margin:0;color:var(--admin-earth);">Signed in as: <strong>${esc(currentAdminUser?.email)}</strong> · Realtime: <strong>Connected</strong>.</p></div>`;
  }
}

function wireTabEvents() {
  document.querySelectorAll(".js-go-tab").forEach((b) => {
    b.addEventListener("click", () => {
      activeTab = b.dataset.tab;
      renderShell();
    });
  });

  if (activeTab === "products") {
    const addForm = document.getElementById("addProductForm");
    addForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msgEl = document.getElementById("addProdMsg");
      msgEl.textContent = "";
      try {
        const { error } = await supabase.from("products").insert({
          name: document.getElementById("newName").value.trim(),
          variant: document.getElementById("newVariant").value.trim(),
          price: Number(document.getElementById("newPrice").value),
          stock: Number(document.getElementById("newStock").value),
          discount_type: document.getElementById("newDiscType").value,
          discount_value: Number(document.getElementById("newDiscVal").value || 0),
          image_url: document.getElementById("newImg").value.trim() || "assets/logo.png",
          active: true
        });
        if (error) throw error;
        await fetchAdminData();
        statusBanner = "Product added and published live!";
        renderShell();
      } catch (err) {
        msgEl.textContent = err?.message || "Could not add product.";
      }
    });

    document.querySelectorAll(".js-save-prod").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const row = btn.closest("tr");
        const id = row.dataset.pid;
        btn.disabled = true;
        btn.textContent = "Saving...";
        try {
          const { error } = await supabase
            .from("products")
            .update({
              price: Number(row.querySelector(".js-p-price").value),
              discount_type: row.querySelector(".js-p-dtype").value,
              discount_value: Number(row.querySelector(".js-p-dval").value || 0),
              stock: Number(row.querySelector(".js-p-stock").value),
              active: row.querySelector(".js-p-active").checked
            })
            .eq("id", id);
          if (error) throw error;
          await fetchAdminData();
          statusBanner = "Saved! Client storefront updated in real time.";
          renderShell();
        } catch (err) {
          statusBanner = err?.message || "Error saving product.";
          btn.disabled = false;
          btn.textContent = "Save";
        }
      });
    });
  }

  if (activeTab === "price-analysis" && liveProducts.length > 0) {
    const prodSelect = document.getElementById("calcProd");
    const herb = document.getElementById("calcHerb");
    const pack = document.getElementById("calcPack");
    const saveBtn = document.getElementById("saveCostBtn");
    const msgEl = document.getElementById("costSaveMsg");

    const updateCalc = () => {
      const prod = liveProducts.find((p) => p.id === prodSelect.value) || liveProducts[0];
      const cost = Math.max(0, Number(herb.value) || 0) + Math.max(0, Number(pack.value) || 0);
      const sell = getEffectivePrice(prod);
      const profit = sell - cost;
      const marginPct = sell > 0 ? Math.round((profit / sell) * 100) : 0;

      document.getElementById("outCost").textContent = `₹${cost}`;
      document.getElementById("outPrice").textContent = `₹${sell}`;
      document.getElementById("outProfit").textContent = `₹${profit}`;
      document.getElementById("outMargin").textContent = `${marginPct}%`;
    };

    prodSelect.addEventListener("change", () => {
      const c = liveCostsMap.get(prodSelect.value);
      herb.value = Number(c?.cost_price ?? 120);
      pack.value = Number(c?.packaging_cost ?? 45);
      msgEl.textContent = "";
      updateCalc();
    });

    [herb, pack].forEach((el) => el.addEventListener("input", updateCalc));

    saveBtn.addEventListener("click", async () => {
      saveBtn.disabled = true;
      msgEl.textContent = "Saving...";
      try {
        const { error } = await supabase.from("product_costs").upsert({
          product_id: prodSelect.value,
          cost_price: Math.max(0, Number(herb.value) || 0),
          packaging_cost: Math.max(0, Number(pack.value) || 0),
          updated_at: new Date().toISOString()
        });
        if (error) throw error;
        await fetchAdminData();
        msgEl.textContent = "Saved to private product_costs table.";
      } catch (err) {
        msgEl.textContent = err?.message || "Could not save costing.";
      } finally {
        saveBtn.disabled = false;
      }
    });

    updateCalc();
  }

  if (activeTab === "sales") {
    document.querySelectorAll(".js-order-status").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const oid = sel.closest("tr").dataset.oid;
        sel.disabled = true;
        try {
          const { error } = await supabase
            .from("orders")
            .update({ order_status: sel.value })
            .eq("id", oid);
          if (error) throw error;
          await fetchAdminData();
          statusBanner = `Order status updated to '${sel.value}'.`;
          renderShell();
        } catch (err) {
          statusBanner = err?.message || "Could not update order status.";
          sel.disabled = false;
        }
      });
    });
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
            <span class="preview-pill" style="background:#e6f4ea;color:#1a532d;">Live Sync</span>
            <a href="/products.html" target="_blank" style="font-size:.82rem;color:var(--admin-earth);text-decoration:none;">Storefront ↗</a>
          </div>
        </header>
        <main class="admin-content" id="adminContent">
          ${statusBanner ? `<div class="admin-card" style="padding:12px 18px;margin-bottom:16px;background:#eef7f0;border-color:#b7dec0;color:#1a532d;font-size:.88rem;">${esc(statusBanner)}</div>` : ""}
          ${renderTabBody()}
        </main>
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
      statusBanner = "";
      closeDrawer();
      renderShell();
    });
  });

  document.getElementById("adminSignOutBtn")?.addEventListener("click", async () => {
    if (realtimeChannel) {
      await supabase.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
    await supabase?.auth.signOut().catch(() => {});
    currentAdminUser = null;
    renderLogin();
  });

  wireTabEvents();
}

async function boot() {
  if (!hasValidConfig()) {
    renderLogin("Supabase configuration missing in .env / config/supabase.js.");
    return;
  }

  supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user;
    if (user && !user.is_anonymous) {
      const isAdmin = await verifyAdminRole(user.id);
      if (isAdmin) {
        currentAdminUser = user;
        await fetchAdminData();
        startRealtime();
        renderShell();
        return;
      }
    }
  } catch {
    // Fall through to login screen
  }

  renderLogin();
}

boot();
