(function () {
  "use strict";

  class ApiError extends Error {
    constructor(message, status = 0) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  }

  const queryKeys = ["page", "limit", "search", "min_price", "max_price", "min_rating", "sort_by", "order"];

  function errorMessage(path, status) {
    if (path === "auth/login" && status === 401) return "Email or password is incorrect.";
    if (path === "auth/register" && status === 409) return "This email is already registered. Please sign in.";
    if (path.startsWith("auth/") && status === 400) return "Check your email and password and try again.";
    if (status === 401) return "Your session has expired. Please sign in again.";
    if (path === "cart/apply-promo" && status === 400) return "Promo code is invalid or inactive.";
    if (path.startsWith("cart/items") && status === 400) return "The requested quantity is unavailable. Check the stock and try again.";
    if (status === 404) return path.startsWith("cart") ? "This cart item is no longer available. Refresh your cart." : "Product not found.";
    return "Unable to complete the request. Please try again.";
  }

  async function request(path, { query = {}, signal, method = "GET", body, auth = false } = {}) {
    const base = window.ShopConfig.apiBaseUrl.replace(/\/+$/, "");
    const url = new URL(`${base}/${path.replace(/^\/+/, "")}`, window.location.href);
    queryKeys.forEach(key => {
      if (query[key] !== undefined && query[key] !== null && query[key] !== "") {
        url.searchParams.set(key, String(query[key]));
      }
    });

    const token = auth ? window.ShopSession?.token() : null;
    if (auth && !token) throw new ApiError("Please sign in to continue.", 401);
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, window.ShopConfig.requestTimeoutMs);

    try {
      const response = await fetch(url, {
        method,
        cache: auth || path.startsWith("auth/") ? "no-store" : "default",
        headers: {
          Accept: "application/json",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 401 && token) window.ShopSession?.invalidate(token);
        throw new ApiError(errorMessage(path, response.status), response.status);
      }
      if (!data || typeof data !== "object") throw new ApiError("The server returned an invalid response.");
      return data;
    } catch (error) {
      if (signal?.aborted || error instanceof ApiError) throw error;
      throw new ApiError(path.startsWith("auth/")
        ? "Unable to confirm sign-in. Please try signing in again."
        : method === "GET"
        ? "Unable to connect to the store. Please try again."
        : "Unable to confirm the request. Check your cart before trying again.");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  window.ShopApi = Object.freeze({
    ApiError,
    listProducts: async (query = {}, options = {}) => {
      const data = await request("products", { ...options, query });
      if (!Array.isArray(data.items) || !data.meta || !Number.isInteger(data.meta.total_items)) {
        throw new ApiError("The server returned an invalid product list.");
      }
      return data;
    },
    getProduct: (id, options) => request(`products/${encodeURIComponent(id)}`, options),
    register: body => request("auth/register", { method: "POST", body }),
    login: body => request("auth/login", { method: "POST", body }),
    getMe: () => request("auth/me", { auth: true }),
    getCart: options => request("cart", { ...options, auth: true }),
    addCartItem: (productId, quantity) => request("cart/items", { method: "POST", auth: true, body: { productId, quantity } }),
    updateCartItem: (id, quantity) => request(`cart/items/${encodeURIComponent(id)}`, { method: "PATCH", auth: true, body: { quantity } }),
    removeCartItem: id => request(`cart/items/${encodeURIComponent(id)}`, { method: "DELETE", auth: true }),
    applyPromo: (code, options) => request("cart/apply-promo", { ...options, method: "POST", auth: true, body: { code } })
  });
})();
