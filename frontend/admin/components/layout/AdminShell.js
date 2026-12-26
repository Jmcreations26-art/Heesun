export function createAdminShell({ navItems = [], activeRouteId = "dashboard" } = {}) {
  return {
    role: "admin-layout-shell",
    navItems,
    activeRouteId
  };
}
