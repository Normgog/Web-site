const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const auth = (name = "a") => ({ access_token: `fixture-token-${name}`, user: { id: `user-${name}`, email: `${name}@example.com` } });
const cart = (quantity = 1) => ({
  id: "cart-id", items: quantity ? [{ id: "cart-item-id", productId: "product-id", quantity,
    product: { id: "product-id", title: "Server product", price: 10, stockQuantity: 20, images: [] }, line_total: quantity * 10 }] : [],
  total_quantity: quantity, subtotal: quantity * 10, total: quantity * 10
});
const discount = value => ({ cart: value, promo: { code: "SAVE10", discount_percentage: 10 },
  subtotal: value.subtotal, discount_amount: value.subtotal / 10, total: value.subtotal * 0.9 });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

function load(handler, initial = {}) {
  const storage = new Map(Object.entries(initial));
  const listeners = new Map();
  const window = {
    location: new URL("http://localhost:5500/account.html"),
    ShopConfig: { apiBaseUrl: "http://localhost:3101/api", requestTimeoutMs: 1000 },
    addEventListener(type, listener) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(listener); },
    dispatchEvent(event) { for (const listener of listeners.get(event.type) || []) listener(event); }
  };
  const context = vm.createContext({
    window, URL, AbortController, setTimeout, clearTimeout,
    CustomEvent: class { constructor(type) { this.type = type; } },
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) },
    localStorage: { setItem() { throw new Error("Credentials must never be saved to localStorage"); } },
    fetch: async (url, options) => handler(new URL(String(url)), options)
  });
  for (const file of ["api.js", "session.js", "cart-store.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", file), "utf8"), context);
  }
  return { app: window, storage };
}

test("only protected requests receive the current bearer token; login credentials stay in the body", async () => {
  const calls = [];
  const { app, storage } = load(async (url, options) => {
    calls.push({ path: url.pathname, ...options });
    return response(url.pathname.endsWith("login") ? auth() : url.pathname.endsWith("products") ? { items: [], meta: { total_items: 0 } } : cart());
  });
  await app.ShopSession.login({ email: "a@example.com", password: "Fixture123" });
  await app.ShopApi.listProducts();
  await app.ShopApi.addCartItem("product-id", 2);
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.equal(calls[0].method, "POST");
  assert.equal(JSON.parse(calls[0].body).password, "Fixture123");
  assert.equal(calls[1].headers.Authorization, undefined);
  assert.equal(calls[2].headers.Authorization, "Bearer fixture-token-a");
  assert.equal(calls[2].cache, "no-store");
  assert.deepEqual(JSON.parse(calls[2].body), { productId: "product-id", quantity: 2 });
  assert.equal(storage.get("shop.access_token"), "fixture-token-a");
  assert.equal([...storage.values()].some(value => value.includes("Fixture123")), false);
});

test("protected requests without a session never reach the network", async () => {
  let calls = 0;
  const { app } = load(() => { calls++; return response(cart()); });
  await assert.rejects(app.ShopApi.getCart(), error => error.status === 401);
  assert.equal(calls, 0);
});

test("a saved session is validated against auth/me and a rejected token is removed", async () => {
  const { app, storage } = load(async () => response({}, 401), { "shop.access_token": "expired-fixture" });
  await app.ShopSession.ready();
  assert.equal(app.ShopSession.state().status, "guest");
  assert.equal(app.ShopSession.token(), null);
  assert.equal(storage.has("shop.access_token"), false);
});

test("temporary verification failures preserve the token and can recover", async () => {
  let online = false;
  const { app } = load(async () => {
    if (!online) throw new Error("offline");
    return response({ sub: "user-a", email: "a@example.com" });
  }, { "shop.access_token": "fixture-token-a" });
  await app.ShopSession.ready();
  assert.equal(app.ShopSession.state().status, "unavailable");
  assert.equal(app.ShopSession.token(), "fixture-token-a");
  online = true;
  await app.ShopSession.retry();
  assert.equal(app.ShopSession.isAuthenticated(), true);
});

test("an old request returning 401 cannot log out a newly signed-in account", async () => {
  const old = deferred();
  const { app } = load(async (url, options) => {
    if (url.pathname.endsWith("login")) return response(auth(JSON.parse(options.body).email[0]));
    return old.promise;
  });
  await app.ShopSession.login({ email: "a@example.com" });
  const request = app.ShopApi.getCart();
  await app.ShopSession.login({ email: "b@example.com" });
  old.resolve(response({}, 401));
  await assert.rejects(request);
  assert.equal(app.ShopSession.state().user.id, "user-b");
});

test("signing out during sign-in prevents a late response from restoring the account", async () => {
  const pending = deferred();
  const { app, storage } = load(() => pending.promise);
  const signIn = app.ShopSession.login({ email: "a@example.com" });
  app.ShopSession.logout();
  pending.resolve(response(auth()));
  await assert.rejects(signIn, /cancelled/);
  assert.equal(app.ShopSession.isAuthenticated(), false);
  assert.equal(storage.has("shop.access_token"), false);
});

test("return URLs cannot redirect credentials to an external origin or another account page", () => {
  const { app } = load();
  for (const target of ["https://example.com/cart.html", "//example.com/cart.html", "javascript:alert(1)", "account.html"]) {
    assert.equal(app.ShopSession.safeReturn(target), "basket.html");
  }
  assert.equal(app.ShopSession.safeReturn("cart.html?id=product-id"), "cart.html?id=product-id");
});

test("cart writes use item IDs while product addition uses a product ID", async () => {
  const calls = [];
  const { app } = load(async (url, options) => {
    if (url.pathname.endsWith("login")) return response(auth());
    calls.push({ path: url.pathname, method: options.method, body: options.body });
    return response(cart(options.method === "DELETE" ? 0 : 2));
  });
  await app.ShopSession.login({});
  await app.ShopCart.add("product-id", 2);
  await app.ShopCart.update("cart-item-id", 3);
  await app.ShopCart.remove("cart-item-id");
  assert.equal(calls[0].path, "/api/cart/items");
  assert.equal(JSON.parse(calls[0].body).productId, "product-id");
  assert.equal(calls[1].path, "/api/cart/items/cart-item-id");
  assert.equal(calls[1].method, "PATCH");
  assert.equal(calls[2].method, "DELETE");
  assert.equal(app.ShopCart.state().cart.total_quantity, 0);
});

test("logout clears private cart data and late reads from the old account are ignored", async () => {
  const old = deferred();
  let user = "a";
  const { app } = load(async (url, options) => {
    if (url.pathname.endsWith("login")) { user = JSON.parse(options.body).email[0]; return response(auth(user)); }
    return user === "a" ? old.promise : response(cart(2));
  });
  await app.ShopSession.login({ email: "a@example.com" });
  const read = app.ShopCart.refresh();
  await new Promise(resolve => setImmediate(resolve));
  app.ShopSession.logout();
  assert.equal(app.ShopCart.state().cart, null);
  await app.ShopSession.login({ email: "b@example.com" });
  await app.ShopCart.refresh();
  old.resolve(response(cart(19)));
  await read;
  assert.equal(app.ShopCart.state().cart.total_quantity, 2);
});

test("duplicate cart mutations are blocked while a write is pending", async () => {
  const pending = deferred();
  let writes = 0;
  const { app } = load(async url => {
    if (url.pathname.endsWith("login")) return response(auth());
    writes++;
    return pending.promise;
  });
  await app.ShopSession.login({});
  const first = app.ShopCart.add("product-id", 1);
  await new Promise(resolve => setImmediate(resolve));
  await assert.rejects(app.ShopCart.add("product-id", 1), /wait/);
  pending.resolve(response(cart()));
  await first;
  assert.equal(writes, 1);
});

test("promo totals are recalculated on the server after quantity changes", async () => {
  let value = cart();
  let promoRequests = 0;
  const { app, storage } = load(async (url, options) => {
    if (url.pathname.endsWith("login")) return response(auth());
    if (url.pathname.endsWith("apply-promo")) { promoRequests++; return response(discount(value)); }
    if (options.method === "PATCH") value = cart(JSON.parse(options.body).quantity);
    return response(value);
  });
  await app.ShopSession.login({});
  await app.ShopCart.refresh();
  await app.ShopCart.applyPromo("save10");
  await app.ShopCart.update("cart-item-id", 3);
  assert.equal(app.ShopCart.state().promo.total, 27);
  assert.equal(promoRequests, 2);
  assert.equal(storage.get("shop.promo.user-a"), "SAVE10");
});

test("failed discount recalculation cannot reuse totals from an older quantity", async () => {
  let value = cart();
  let failPromo = false;
  const { app } = load(async (url, options) => {
    if (url.pathname.endsWith("login")) return response(auth());
    if (url.pathname.endsWith("apply-promo")) return response(failPromo ? {} : discount(value), failPromo ? 503 : 200);
    if (options.method === "PATCH") value = cart(2);
    return response(value);
  });
  await app.ShopSession.login({});
  await app.ShopCart.applyPromo("SAVE10");
  failPromo = true;
  await app.ShopCart.update("cart-item-id", 2);
  assert.equal(app.ShopCart.state().cart.total, 20);
  assert.equal(app.ShopCart.state().promo, null);
  assert.match(app.ShopCart.state().promoError, /recalculate/);
});

test("an invalid new promo preserves the previously accepted discount", async () => {
  const { app } = load(async (url, options) => {
    if (url.pathname.endsWith("login")) return response(auth());
    return JSON.parse(options.body).code === "SAVE10" ? response(discount(cart())) : response({}, 400);
  });
  await app.ShopSession.login({});
  await app.ShopCart.applyPromo("SAVE10");
  await assert.rejects(app.ShopCart.applyPromo("WRONG"));
  assert.equal(app.ShopCart.state().promo.total, 9);
  assert.equal(app.ShopCart.state().code, "SAVE10");
  assert.match(app.ShopCart.state().promoError, /invalid/);
});

test("promo preferences from one account are not applied to another account", async () => {
  let promos = 0;
  const { app } = load(async (url, options) => {
    if (url.pathname.endsWith("login")) return response(auth(JSON.parse(options.body).email[0]));
    if (url.pathname.endsWith("apply-promo")) { promos++; return response(discount(cart())); }
    return response(cart());
  }, { "shop.promo.user-a": "SAVE10" });
  await app.ShopSession.login({ email: "a@example.com" });
  await app.ShopCart.refresh();
  assert.equal(promos, 1);
  await app.ShopSession.login({ email: "b@example.com" });
  await app.ShopCart.refresh();
  assert.equal(promos, 1);
  assert.equal(app.ShopCart.state().code, "");
});

test("a write with an uncertain network result is never automatically retried", async () => {
  let writes = 0;
  const { app } = load(async url => {
    if (url.pathname.endsWith("login")) return response(auth());
    writes++;
    throw new Error("connection lost");
  });
  await app.ShopSession.login({});
  await assert.rejects(app.ShopCart.add("product-id", 1));
  assert.equal(writes, 1);
  assert.equal(app.ShopCart.state().cart, null);
  assert.match(app.ShopCart.state().error, /confirm/);
});
