(function () {
  "use strict";

  let state = { cart: null, promo: null, code: "", loading: false, busy: false, error: "", promoError: "" };
  let sequence = 0;
  let pendingRead = null;
  let readController;

  function emit() { window.dispatchEvent(new CustomEvent("shop:cart-change")); }
  function validCart(cart) {
    if (!Array.isArray(cart?.items) || !Number.isFinite(cart.total_quantity) || !Number.isFinite(cart.total) || !Number.isFinite(cart.subtotal)) {
      throw new window.ShopApi.ApiError("The server returned an invalid cart. Please refresh.");
    }
    return cart;
  }
  function readCode(userId) {
    try { return sessionStorage.getItem(`shop.promo.${userId}`) || ""; } catch { return ""; }
  }
  function saveCode(userId, code) {
    try {
      if (code) sessionStorage.setItem(`shop.promo.${userId}`, code);
      else sessionStorage.removeItem(`shop.promo.${userId}`);
    } catch { /* Promo still works for this page without persistence. */ }
  }
  function reset() {
    sequence++;
    readController?.abort();
    pendingRead = null;
    state = { cart: null, promo: null, code: "", loading: false, busy: false, error: "", promoError: "" };
    emit();
  }

  async function requireUser() {
    await window.ShopSession.ready();
    if (!window.ShopSession.isAuthenticated()) {
      const session = window.ShopSession.state();
      throw new window.ShopApi.ApiError(session.error || "Please sign in to view your cart.", session.status === "unavailable" ? 0 : 401);
    }
    return window.ShopSession.state().user.id;
  }

  function validPromo(result) {
    validCart(result.cart);
    if (!Number.isFinite(result.discount_amount) || !Number.isFinite(result.total) || !result.promo?.code) {
      throw new window.ShopApi.ApiError("Unable to verify the discount. Please apply the code again.");
    }
    return result;
  }

  async function calculate(cart, code, signal) {
    validCart(cart);
    if (!code || !cart.items.length) return { cart, promo: null, code, promoError: "" };
    try {
      const result = validPromo(await window.ShopApi.applyPromo(code, { signal }));
      return { cart: result.cart, promo: result, code: result.promo.code, promoError: "" };
    } catch (failure) {
      if (failure.status === 401 || signal?.aborted) throw failure;
      return { cart, promo: null, code: failure.status === 400 ? "" : code, promoError: "Unable to recalculate the discount. Please apply the code again." };
    }
  }

  async function refresh() {
    const userId = await requireUser();
    if (state.busy) return state.cart;
    if (pendingRead) return pendingRead;
    const version = window.ShopSession.revision();
    const ticket = ++sequence;
    const controller = new AbortController();
    readController = controller;
    state = { ...state, loading: true, error: "" };
    emit();
    const pending = (async () => {
      try {
        const cart = await window.ShopApi.getCart({ signal: controller.signal });
        const result = await calculate(cart, state.code || readCode(userId), controller.signal);
        if (ticket !== sequence || version !== window.ShopSession.revision()) return null;
        state = { ...state, ...result, error: "" };
        saveCode(userId, result.code);
        return result.cart;
      } catch (failure) {
        if (ticket === sequence && version === window.ShopSession.revision()) state = { ...state, cart: null, promo: null, error: failure.message };
        throw failure;
      } finally {
        if (ticket === sequence) { state = { ...state, loading: false }; pendingRead = null; emit(); }
      }
    })();
    pendingRead = pending;
    return pending;
  }

  async function mutate(action, promoCode) {
    const userId = await requireUser();
    if (state.busy) throw new window.ShopApi.ApiError("Please wait for the current change to finish.");
    const version = window.ShopSession.revision();
    const ticket = ++sequence;
    readController?.abort();
    pendingRead = null;
    state = { ...state, busy: true, loading: false, error: "", ...(promoCode === undefined ? {} : { promoError: "" }) };
    emit();
    try {
      const response = await action();
      if (ticket !== sequence || version !== window.ShopSession.revision()) return null;
      const result = promoCode === undefined
        ? await calculate(validCart(response), state.code || readCode(userId))
        : { cart: validPromo(response).cart, promo: response, code: response.promo.code, promoError: "" };
      if (ticket !== sequence || version !== window.ShopSession.revision()) return null;
      state = { ...state, ...result, error: "" };
      saveCode(userId, result.code);
      return result.cart;
    } catch (failure) {
      if (ticket === sequence && version === window.ShopSession.revision()) {
        state = { ...state,
          ...(failure.status === 0 ? { cart: null, promo: null } : {}),
          ...(promoCode === undefined ? { error: failure.message } : { promoError: failure.message })
        };
      }
      throw failure;
    } finally {
      if (ticket === sequence) { state = { ...state, busy: false }; emit(); }
    }
  }

  window.addEventListener("shop:session-change", reset);
  window.ShopCart = Object.freeze({
    state: () => ({ ...state }),
    refresh,
    add: (productId, quantity) => mutate(() => window.ShopApi.addCartItem(productId, quantity)),
    update: (itemId, quantity) => mutate(() => window.ShopApi.updateCartItem(itemId, quantity)),
    remove: itemId => mutate(() => window.ShopApi.removeCartItem(itemId)),
    applyPromo: code => mutate(() => window.ShopApi.applyPromo(code.trim().toUpperCase()), code),
    removePromo: () => {
      if (state.busy || !window.ShopSession.isAuthenticated()) return;
      const userId = window.ShopSession.state().user.id;
      saveCode(userId, "");
      state = { ...state, promo: null, code: "", promoError: "", error: "" };
      emit();
    }
  });
})();
