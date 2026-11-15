const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function load(fetch, config = {}) {
  const window = {
    location: { href: "http://localhost:5500/index.html" },
    ShopConfig: { apiBaseUrl: "http://localhost:3101/api/", requestTimeoutMs: 1000, ...config }
  };
  const context = vm.createContext({ window, fetch, URL, AbortController, setTimeout, clearTimeout, Intl });
  for (const file of ["api.js", "product-data.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", file), "utf8"), context);
  }
  return window;
}
const json = (data, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => data });
const id = "555ca399-7d20-444c-a12a-1ff77310665c";
const raw = {
  id, title: "Premium Wireless Headphones", description: "Fresh description", price: 42.5,
  rating: 4.5, stockQuantity: 2, images: ["https://res.cloudinary.com/demo/image.jpg"]
};

test("catalog query preserves all server filters, zero values and escaped search", async () => {
  let requested;
  const app = load(async url => {
    requested = url;
    return json({ items: [], meta: { total_items: 0, total_pages: 0, current_page: 2, limit: 3 } });
  });
  await app.ShopApi.listProducts({ page: 2, limit: 3, search: "head & phone?", min_price: 0,
    max_price: 1000, min_rating: 0, sort_by: "price", order: "desc", password: "must-not-be-sent" });
  assert.equal(requested.origin + requested.pathname, "http://localhost:3101/api/products");
  assert.deepEqual(Object.fromEntries(requested.searchParams), {
    page: "2", limit: "3", search: "head & phone?", min_price: "0", max_price: "1000",
    min_rating: "0", sort_by: "price", order: "desc"
  });
});

test("HTTP errors preserve status and never expose server internals", async () => {
  const app = load(async () => json({ message: "secret backend details" }, 500));
  await assert.rejects(app.ShopApi.listProducts(), error => error.status === 500 && !error.message.includes("secret"));
});

test("non-JSON success responses are reported as errors", async () => {
  const app = load(async () => ({ ok: true, json: async () => { throw new SyntaxError(); } }));
  await assert.rejects(app.ShopApi.listProducts(), /invalid response/);
});

test("an invalid product page is rejected", async () => {
  const app = load(async () => json({ products: [raw] }));
  await assert.rejects(app.ShopApi.listProducts(), /invalid product list/);
});

function pendingFetch(url, { signal }) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) reject(new Error("aborted"));
    else signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  });
}

test("a timed out request finishes with a recoverable connection error", async () => {
  const app = load(pendingFetch, { requestTimeoutMs: 5 });
  await assert.rejects(app.ShopApi.listProducts(), /Unable to connect/);
});

test("caller cancellation aborts the underlying fetch", async () => {
  let signal;
  const app = load((url, options) => { signal = options.signal; return pendingFetch(url, options); });
  const controller = new AbortController();
  const request = app.ShopApi.listProducts({}, { signal: controller.signal });
  controller.abort();
  await assert.rejects(request);
  assert.equal(signal.aborted, true);
});

test("API values override supplemental demo metadata", () => {
  const app = load();
  const product = app.ProductData.adapt(raw, [{
    legacyId: "old-link", title: raw.title, category: "Audio", price: 999, description: "Old",
    images: ["https://example.com/old.jpg"], highlights: { battery: "40h" }
  }]);
  assert.equal(product.id, id);
  assert.equal(product.legacyId, "old-link");
  assert.equal(product.price.current, 42.5);
  assert.equal(product.description, "Fresh description");
  assert.equal(product.stockQuantity, 2);
  assert.equal(product.media.mainImage, raw.images[0]);
  assert.equal(product.category.main, "Audio");
});

test("new API products render without metadata and unsafe image schemes are excluded", () => {
  const app = load();
  const product = app.ProductData.adapt({ ...raw, title: "New product", images: ["javascript:alert(1)"] });
  assert.equal(product.name, "New product");
  assert.equal(product.category.main, "Electronics");
  assert.equal(product.media.mainImage, "data/image-unavailable.svg");
});

test("UUID links request the product directly", async () => {
  const calls = [];
  const app = load(async url => { calls.push(String(url)); return json(raw); });
  const product = await app.ProductData.findProduct(id);
  assert.equal(product.id, id);
  assert.deepEqual(calls, [`http://localhost:3101/api/products/${id}`]);
});

test("legacy links resolve to a live API product and reuse optional metadata", async () => {
  let metadataCalls = 0;
  const app = load(async url => {
    if (String(url) === "data/product-details.json") {
      metadataCalls++;
      return json([{ legacyId: "old-link", title: raw.title }]);
    }
    assert.equal(url.searchParams.get("search"), raw.title);
    return json({ items: [raw], meta: { total_items: 1 } });
  });
  assert.equal((await app.ProductData.findProduct("old-link")).id, id);
  await app.ProductData.loadDetails();
  assert.equal(metadataCalls, 1);
});

test("deleted legacy products do not reappear from local JSON", async () => {
  const app = load(async url => String(url) === "data/product-details.json"
    ? json([{ legacyId: "old-link", title: raw.title }])
    : json({ items: [], meta: { total_items: 0 } }));
  await assert.rejects(app.ProductData.findProduct("old-link"), error => error.status === 404);
});
