(function () {
  "use strict";

  const key = "shop.access_token";
  let accessToken = null;
  try { accessToken = sessionStorage.getItem(key) || null; } catch { /* Memory-only session if storage is unavailable. */ }
  let user = null;
  let status = accessToken ? "restoring" : "guest";
  let error = "";
  let revision = 0;
  let readyPromise = Promise.resolve();

  function emit() { window.dispatchEvent(new CustomEvent("shop:session-change")); }
  function save() {
    try {
      if (accessToken) sessionStorage.setItem(key, accessToken);
      else sessionStorage.removeItem(key);
    } catch { /* The current page can still use an in-memory token. */ }
  }

  function clear(message = "") {
    revision++;
    accessToken = null;
    user = null;
    status = "guest";
    error = message;
    save();
    emit();
  }

  async function restore() {
    if (!accessToken) return;
    const version = revision;
    status = "restoring";
    error = "";
    emit();
    try {
      const claims = await window.ShopApi.getMe();
      if (revision !== version) return;
      if (!claims.sub || !claims.email) throw new Error("Invalid session response");
      user = { id: claims.sub, email: claims.email };
      status = "authenticated";
    } catch (failure) {
      if (revision !== version) return;
      status = "unavailable";
      error = "Unable to verify your session. Please try again.";
    }
    emit();
  }

  function authenticate(action, credentials) {
    const version = ++revision;
    accessToken = null;
    user = null;
    status = "authenticating";
    error = "";
    save();
    emit();
    const pending = (async () => {
      try {
        const result = await window.ShopApi[action](credentials);
        if (revision !== version) throw new window.ShopApi.ApiError("Sign-in was cancelled. Please try again.");
        if (typeof result.access_token !== "string" || !result.access_token || !result.user?.id || !result.user?.email) {
          throw new window.ShopApi.ApiError("Unable to verify the sign-in response. Please try again.");
        }
        accessToken = result.access_token;
        user = { id: result.user.id, email: result.user.email };
        status = "authenticated";
        save();
        emit();
        return user;
      } catch (failure) {
        if (revision === version) {
          status = "guest";
          error = failure.message;
          emit();
        }
        throw failure;
      }
    })();
    readyPromise = pending.catch(() => {});
    return pending;
  }

  function loginUrl(returnTo) {
    const url = new URL("account.html", window.location.href);
    url.searchParams.set("return", returnTo || "basket.html");
    return url.href;
  }

  function safeReturn(raw) {
    try {
      const url = new URL(raw || "basket.html", window.location.href);
      const file = url.pathname.split("/").pop();
      if (url.origin === window.location.origin && ["index.html", "cart.html", "basket.html"].includes(file)) {
        return `${file}${url.search}${url.hash}`;
      }
    } catch { /* Use the cart for invalid or external return URLs. */ }
    return "basket.html";
  }

  window.ShopSession = Object.freeze({
    state: () => ({ status, user: user ? { ...user } : null, error }),
    revision: () => revision,
    token: () => accessToken,
    isAuthenticated: () => status === "authenticated" && Boolean(accessToken && user),
    ready: () => readyPromise,
    login: credentials => authenticate("login", credentials),
    register: credentials => authenticate("register", credentials),
    logout: () => clear(),
    invalidate: token => { if (token === accessToken) clear("Your session has expired. Please sign in again."); },
    retry: () => { readyPromise = restore(); return readyPromise; },
    loginUrl,
    safeReturn
  });
  readyPromise = restore();
})();
