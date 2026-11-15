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

  async function request(path, { query = {}, signal } = {}) {
    const base = window.ShopConfig.apiBaseUrl.replace(/\/+$/, "");
    const url = new URL(`${base}/${path.replace(/^\/+/, "")}`, window.location.href);
    queryKeys.forEach(key => {
      if (query[key] !== undefined && query[key] !== null && query[key] !== "") {
        url.searchParams.set(key, String(query[key]));
      }
    });

    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, window.ShopConfig.requestTimeoutMs);

    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: controller.signal
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new ApiError(
          response.status === 404 ? "Product not found." : "Unable to load products. Please try again.",
          response.status
        );
      }
      if (!data || typeof data !== "object") throw new ApiError("The server returned an invalid response.");
      return data;
    } catch (error) {
      if (signal?.aborted || error instanceof ApiError) throw error;
      throw new ApiError("Unable to connect to the store. Please try again.");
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
    getProduct: (id, options) => request(`products/${encodeURIComponent(id)}`, options)
  });
})();
