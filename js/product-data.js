(function () {
  "use strict";

  let detailsPromise;
  const normalizeTitle = title => String(title).trim().toLowerCase();
  const isUuid = id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const money = value => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);

  async function loadDetails() {
    if (!detailsPromise) {
      detailsPromise = fetch("data/product-details.json")
        .then(response => response.ok ? response.json() : [])
        .then(data => Array.isArray(data) ? data : [])
        .catch(() => []);
    }
    return detailsPromise;
  }

  function adapt(product, details = []) {
    const extra = details.find(item => normalizeTitle(item.title) === normalizeTitle(product.title));
    const category = extra?.category || "Electronics";
    const images = (product.images || []).filter(url => {
      try { return ["https:", "http:"].includes(new URL(url).protocol); }
      catch { return false; }
    });
    return {
      id: product.id,
      legacyId: extra?.legacyId,
      name: product.title,
      description: product.description || "",
      price: { current: Number(product.price), formatted: money(Number(product.price)) },
      rating: { value: Number(product.rating) || 0 },
      category: { main: category, breadcrumbs: ["Products", category, product.title] },
      media: { mainImage: images[0] || "data/image-unavailable.svg", gallery: images },
      stockQuantity: Number(product.stockQuantity),
      highlights: extra?.highlights || {},
      sections: extra?.sections || []
    };
  }

  async function findProduct(id, options = {}) {
    if (isUuid(id)) return window.ShopApi.getProduct(id, options);
    const details = await loadDetails();
    const extra = details.find(item => item.legacyId === id);
    if (!extra) throw new window.ShopApi.ApiError("Product not found.", 404);
    const page = await window.ShopApi.listProducts({ search: extra.title, limit: 100 }, options);
    const product = page.items.find(item => normalizeTitle(item.title) === normalizeTitle(extra.title));
    if (!product) throw new window.ShopApi.ApiError("Product not found.", 404);
    return product;
  }

  window.ProductData = Object.freeze({ loadDetails, adapt, findProduct, isUuid, money });
})();
