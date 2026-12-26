import { apiRequest } from "../../api/client.js";

/**
 * Prepared Admin API Service Layer (Stage 2+ backend endpoints not wired yet).
 */
export const adminApiClient = {
  getHealth() {
    return apiRequest("/health");
  }
};
