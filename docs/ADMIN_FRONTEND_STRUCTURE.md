# HEE SUN — Admin Frontend Architecture Structure

> **Phase:** Architecture & Folder Organization Only (No admin dashboard UI, auth, pricing engine, or backend sales integration is implemented in this phase.)

---

## 1. Existing Frontend Context
- **Technology:** Zero-build Vanilla ES Modules, HTML5, and CSS3 located in `frontend/` and served by `backend/src/app.js`.
- **Isolation:** `frontend/admin/` is completely isolated from the public website (`index.html`, `product.html`, `ingredients.html`, `story.html`, `builder.html`, `auth.html`, `styles.css`, `app.js`). No admin links are exposed in the public navigation.

---

## 2. Folder Responsibilities (`frontend/admin/`)

| Directory | Responsibility |
|---|---|
| `assets/` | Admin-only icons, illustrations, and internal media. |
| `components/layout/` | Structural dashboard chrome (`AdminShell.js`). |
| `components/common/` | Reusable UI primitives (`EmptyState.js`). |
| `components/charts/` | Presentational chart wrappers (`ChartFrame.js`), strictly separated from business/pricing logic. |
| `pages/` | Feature page modules (`Login`, `Dashboard`, `Products`, `Ingredients`, `PriceAnalysis`, `Sales`, `Suppliers`, `Reports`, `Settings`). |
| `hooks/` | Reusable state helpers (`useAsyncState.js`). |
| `services/` | Admin API client layer (`adminApiClient.js`) wrapping `frontend/api/client.js`. |
| `context/` | Isolated admin state store (`adminStore.js`). |
| `types/` | JSDoc type definitions (`models.js`) without inventing backend contracts. |
| `utils/` | Pure formatting and helper functions (`formatters.js`). |
| `constants/` | Navigation definitions and static constants (`navigation.js`). |
| `styles/` | Brand-aligned admin design tokens (`tokens.css`) and base styles (`admin.css`). |
| `routes/` | Admin route registry (`router.js`). |

---

## 3. Component & Page Organization
- **Pages (`pages/<Feature>/index.js`)** orchestrate data fetching via `services/` and pass props into presentational `components/`.
- **Components (`components/`)** remain stateless/presentational where possible; `charts/` never embed costing or margin calculations.

---

## 4. Routing Plan
- **Standalone:** `/admin/login` (`Login`)
- **Authenticated Shell:**
  1. `/admin/dashboard` (`Dashboard`)
  2. `/admin/products` (`Products`)
  3. `/admin/ingredients` (`Ingredients`)
  4. `/admin/price-analysis` (`PriceAnalysis`)
  5. `/admin/sales` (`Sales`)
  6. `/admin/suppliers` (`Suppliers`)
  7. `/admin/reports` (`Reports`)
  8. `/admin/settings` (`Settings`)

---

## 5. Styling Conventions
- Tokens in `styles/tokens.css` mirror the HEE SUN palette (`#254D32` Forest Green, `#526D42` Botanical Green, `#A9B99A` Sage, `#FAF6ED` Warm Cream, `#E9D9BC` Beige, `#79583B` Earth Brown, `#B99A56` Muted Gold) with **Instrument Serif** headings and **DM Sans** UI typography.

---

## 6. Future Backend Integration Points
- `services/adminApiClient.js` delegates HTTP calls through `frontend/api/client.js` (`/api/*`) with centralized timeouts and error normalization.
- Future owner-only endpoints (`/api/admin/auth/*`, `/api/admin/products/*`, `/api/admin/ingredients/*`, `/api/admin/pricing/*`, `/api/admin/sales/*`) will attach here once backend authentication and database persistence are approved.
