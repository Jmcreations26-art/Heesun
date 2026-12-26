import { ADMIN_LOGIN_ROUTE, ADMIN_NAV_ITEMS } from "../constants/navigation.js";

export const ADMIN_ROUTES = Object.freeze([
  ADMIN_LOGIN_ROUTE,
  ...ADMIN_NAV_ITEMS
]);

export function resolveAdminRoute(pathname) {
  return ADMIN_ROUTES.find((r) => r.path === pathname) || ADMIN_LOGIN_ROUTE;
}
