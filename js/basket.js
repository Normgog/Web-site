(function () {
  "use strict";
  let details = [];

  function text(id, value) { document.getElementById(id).textContent = value; }

  function showStatus(message, action) {
    const status = document.getElementById("basket-status");
    status.hidden = false;
    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    status.replaceChildren(paragraph);
    if (action === "login") {
      const link = document.createElement("a");
      link.className = "primary-button";
      link.href = window.ShopSession.loginUrl("basket.html");
      link.textContent = "Sign in or create an account";
      status.append(link);
    } else if (action === "retry") {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Try again";
      button.addEventListener("click", refresh);
      status.append(button);
    }
  }

  function renderItem(item, disabled) {
    const product = window.ProductData.adapt(item.product, details);
    const article = document.createElement("article");
    article.className = "basket-item";
    article.dataset.itemId = item.id;
    const image = document.createElement("img");
    image.className = "basket-item-image";
    image.src = product.media.mainImage;
    image.alt = product.name;
    image.addEventListener("error", () => { image.src = "data/image-unavailable.svg"; }, { once: true });
    const info = document.createElement("div");
    info.className = "basket-item-info";
    const title = document.createElement("h3");
    title.className = "basket-item-name";
    const link = document.createElement("a");
    link.href = `cart.html?id=${encodeURIComponent(item.productId)}`;
    link.textContent = product.name;
    title.append(link);
    const category = document.createElement("p");
    category.className = "basket-item-category";
    category.textContent = product.category.main;
    const controls = document.createElement("div");
    controls.className = "basket-qty";
    function actionButton(action, label, symbol, unavailable = false) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "basket-qty-btn";
      button.dataset.action = action;
      button.dataset.id = item.id;
      button.setAttribute("aria-label", label);
      button.textContent = symbol;
      button.disabled = disabled || unavailable;
      return button;
    }
    const quantity = document.createElement("span");
    quantity.className = "basket-qty-value";
    quantity.textContent = item.quantity;
    controls.append(
      actionButton("decrease", "Decrease quantity", "−", item.quantity <= 1),
      quantity,
      actionButton("increase", "Increase quantity", "+", item.quantity >= Math.min(product.stockQuantity, 1000))
    );
    info.append(title, category, controls);
    const side = document.createElement("div");
    side.className = "basket-item-side";
    const remove = actionButton("remove", `Remove ${product.name}`, "×");
    remove.className = "basket-remove";
    const prices = document.createElement("div");
    prices.className = "basket-item-price-block";
    const total = document.createElement("p");
    total.className = "basket-item-price";
    total.textContent = window.ProductData.money(item.line_total);
    const each = document.createElement("p");
    each.className = "basket-item-each";
    each.textContent = `${product.price.formatted} each`;
    prices.append(total, each);
    side.append(remove, prices);
    article.append(image, info, side);
    return article;
  }

  function render() {
    const session = window.ShopSession.state();
    const state = window.ShopCart.state();
    const layout = document.getElementById("basket-layout");
    const empty = document.getElementById("empty-cart");
    const notice = document.getElementById("basket-notice");
    const refreshButton = document.getElementById("refresh-cart");
    layout.hidden = true;
    empty.hidden = true;
    notice.hidden = true;
    refreshButton.hidden = !window.ShopSession.isAuthenticated();
    refreshButton.disabled = state.busy || state.loading;
    if (session.status === "restoring" || session.status === "authenticating") {
      showStatus("Checking your account…");
      return;
    }
    if (!window.ShopSession.isAuthenticated()) {
      document.getElementById("basket-list").replaceChildren();
      if (session.status === "unavailable") showStatus(session.error, "retry");
      else showStatus(session.error || "Sign in to view your saved cart.", "login");
      return;
    }
    if (!state.cart) {
      showStatus(state.loading ? "Loading your cart…" : state.error || "Loading your cart…", state.error ? "retry" : undefined);
      return;
    }
    document.getElementById("basket-status").hidden = true;
    notice.hidden = !state.error;
    notice.textContent = state.error;
    empty.hidden = state.cart.items.length !== 0;
    if (!state.cart.items.length) return;
    layout.hidden = false;
    const disabled = state.busy || state.loading || Boolean(state.error);
    document.getElementById("basket-list").setAttribute("aria-busy", String(state.busy || state.loading));
    document.getElementById("basket-list").replaceChildren(...state.cart.items.map(item => renderItem(item, disabled)));
    text("basket-subtotal", window.ProductData.money(state.promo?.subtotal ?? state.cart.subtotal));
    text("basket-total", window.ProductData.money(state.promo?.total ?? state.cart.total));
    document.getElementById("basket-discount-row").hidden = !state.promo;
    if (state.promo) {
      text("basket-discount-label", `Discount (${state.promo.promo.code})`);
      text("basket-discount", `−${window.ProductData.money(state.promo.discount_amount)}`);
    }
    const input = document.getElementById("promo-code");
    if (!input.value && state.code) input.value = state.code;
    input.disabled = disabled;
    document.getElementById("promo-apply-btn").disabled = disabled;
    document.getElementById("promo-apply-btn").textContent = state.busy ? "Wait…" : "Apply";
    document.getElementById("remove-promo").hidden = !state.code;
    document.getElementById("remove-promo").disabled = disabled;
    const promoMessage = document.getElementById("promo-message");
    promoMessage.textContent = state.promoError || (state.promo ? `Promo code ${state.promo.promo.code} applied.` : "");
    promoMessage.hidden = !promoMessage.textContent;
    promoMessage.className = `promo-message ${state.promoError ? "error" : "success"}`;
  }

  async function refresh() {
    if (window.ShopSession.state().status === "unavailable") await window.ShopSession.retry();
    if (window.ShopSession.isAuthenticated()) await window.ShopCart.refresh().catch(() => {});
    render();
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("refresh-cart").addEventListener("click", refresh);
    document.getElementById("basket-list").addEventListener("click", async event => {
      const button = event.target.closest("button[data-action]");
      if (!button || button.disabled) return;
      const item = window.ShopCart.state().cart?.items.find(item => item.id === button.dataset.id);
      if (!item) return;
      try {
        if (button.dataset.action === "remove") await window.ShopCart.remove(item.id);
        else await window.ShopCart.update(item.id, item.quantity + (button.dataset.action === "increase" ? 1 : -1));
      } catch { /* The store exposes the error and provides a refresh action. */ }
    });
    document.getElementById("promo-form").addEventListener("submit", async event => {
      event.preventDefault();
      if (window.ShopCart.state().busy) return;
      const code = document.getElementById("promo-code").value.trim();
      if (!code) return;
      try {
        await window.ShopCart.applyPromo(code);
        document.getElementById("promo-code").value = window.ShopCart.state().code || code;
      } catch { /* The store exposes promo errors next to the form. */ }
    });
    document.getElementById("remove-promo").addEventListener("click", () => {
      document.getElementById("promo-code").value = "";
      window.ShopCart.removePromo();
    });
    window.addEventListener("shop:cart-change", render);
    window.addEventListener("shop:session-change", () => {
      document.getElementById("promo-code").value = "";
      render();
    });
    window.addEventListener("pagehide", () => { document.getElementById("basket-layout").hidden = true; });
    window.ProductData.loadDetails().then(data => { details = data; render(); });
    window.ShopSession.ready().then(refresh);
    render();
  });
})();
