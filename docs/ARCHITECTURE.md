# HEE SUN — System Architecture (Stage 1)

## 1. Overall Application Architecture

HEE SUN is structured as a zero-dependency, modular full-stack Node.js application (ES Modules) with clearly separated `frontend/`, `backend/`, `database/`, `shared/`, and `docs/` directories.

- **Public Website (`frontend/`):** Static HTML5, CSS3, and Vanilla ES JavaScript pages (`index.html`, `product.html`, `ingredients.html`, `story.html`, `builder.html`, `auth.html`), `styles.css`, `app.js`, and `assets/`.
- **API & Static Server (`backend/`):** Native Node.js `http` server (`v22+`) exposing `/api/health` and `/api/public/products` while serving `frontend/` at root URLs (`/`, `/product.html`, `/story.html`, `/assets/...`) with `.mp4` byte-range streaming.
- **Shared Contracts (`shared/`):** Common response envelopes (`buildApiSuccess`, `buildApiError`) and strict public field allowlists (`PUBLIC_PRODUCT_FIELDS`).
- **Database Foundation (`database/`):** Read-only public catalog seed (`database/seed/publicCatalog.json`) and logical schema documentation (`database/schema.md`) for Stage 2+.

---

## 2. Folder Responsibilities

- **`frontend/`:** Public client pages (`index.html`, `product.html`, `ingredients.html`, `story.html`, `builder.html`, `auth.html`), `styles.css`, `app.js`, `assets/`, `config/env.js`, `api/client.js`, and reserved `admin/` directory.
- **`backend/src/config/env.js`:** Environment loader reading `.env` safely without logging secrets.
- **`backend/src/controllers/`:** HTTP request validation and response formatting (`healthController.js`, `publicProductsController.js`).
- **`backend/src/services/`:** Business logic and catalog access (`productService.js`).
- **`backend/src/app.js` & `server.js`:** Routing, CORS, security headers, static `frontend/` serving, `.mp4` byte-range streaming, and error handling.
- **`backend/tests/api.test.js`:** Automated integration tests using `node:test`.
- **`database/`:** `schema.md` (14 future logical entities) and `seed/publicCatalog.json`.
- **`shared/contracts.js`:** Shared allowlist (`sanitizePublicProduct`) and API response builders.

---

## 3. Running Locally & Testing

```powershell
npm start      # Serves frontend/ and /api/* at http://127.0.0.1:8080
npm run dev    # Watch mode
npm test       # Runs backend & static route integration tests
```
