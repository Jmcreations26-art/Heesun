/**
 * Isolated Admin Store (no auth or financial state populated in this phase).
 */
export function createAdminStore() {
  const state = {
    activeRoute: "login",
    sidebarCollapsed: false
  };
  return {
    getState: () => ({ ...state }),
    setActiveRoute: (routeId) => { state.activeRoute = routeId; }
  };
}
