document.addEventListener("DOMContentLoaded", initBasketPage);

const BASKET_TAX_RATE = 0.08;
const PROMO_CODES = {
  SAVE10: 0.10
};
let activePromoCode = "";

function initBasketPage() {
  const basketPage = document.getElementById("basket-page");
  if (!basketPage) return;

  const promoButton = document.getElementById("promo-apply-btn");
  const promoInput = document.getElementById("promo-code");

  basketPage.addEventListener("click", handleBasketActions);

  if (promoButton) {
    promoButton.addEventListener("click", applyPromoCode);
  }

  if (promoInput) {
    promoInput.addEventListener("keydown", handlePromoKeydown);
  }

  renderBasketPage();
}

window.addEventListener("pagehide", () => {
  activePromoCode = "";
});

window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    renderBasketPage();
  }
});

function getBasketCart() {
  return JSON.parse(localStorage.getItem("cart")) || [];
}

function saveBasketCart(cart) {
  localStorage.setItem("cart", JSON.stringify(cart));

  if (typeof updateCartBadge === "function") {
    updateCartBadge();
  }
}

function normalizePromoCode(code) {
  return String(code || "").trim().toUpperCase();
}

function getPromoRate(code) {
  return PROMO_CODES[normalizePromoCode(code)] || 0;
}

function formatPrice(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD"
  }).format(value);
}

function normalizeAssetPath(path) {
  if (!path) return "./data/products_photo/headphones.jfif";
  if (path.startsWith("http")) return path;
  if (path.startsWith("./")) return path;
  if (path.startsWith("/")) return `.${path}`;
  return `./${path}`;
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) {
    element.textContent = value;
  }
}

function setPromoMessage(text, type = "") {
  const promoMessage = document.getElementById("promo-message");
  if (!promoMessage) return;

  if (!text) {
    promoMessage.textContent = "";
    promoMessage.className = "promo-message basket-hidden";
    return;
  }

  promoMessage.textContent = text;
  promoMessage.className = `promo-message ${type}`.trim();
}

function updatePromoUi(isApplied) {
  const promoHint = document.getElementById("promo-hint");
  const promoButton = document.getElementById("promo-apply-btn");

  if (promoHint) {
    promoHint.classList.toggle("basket-hidden", isApplied);
  }

  if (promoButton) {
    promoButton.classList.toggle("applied", isApplied);
  }
}

function updateDiscountRow(code, discount) {
  const discountRow = document.getElementById("basket-discount-row");
  const discountLabel = document.getElementById("basket-discount-label");
  const discountValue = document.getElementById("basket-discount");

  if (!discountRow || !discountLabel || !discountValue) return;

  if (discount > 0) {
    discountRow.classList.remove("basket-hidden");
    discountLabel.textContent = `Discount (${code})`;
    discountValue.textContent = `-${formatPrice(discount)}`;
    discountValue.classList.add("summary-discount");
    return;
  }

  discountRow.classList.add("basket-hidden");
  discountLabel.textContent = "Discount";
  discountValue.textContent = "-$0.00";
  discountValue.classList.remove("summary-discount");
}

function calculateBasketSummary(cart, promoCode) {
  const subtotal = cart.reduce((sum, item) => {
    return sum + Number(item.price) * Number(item.qty);
  }, 0);

  const discountRate = getPromoRate(promoCode);
  const discount = subtotal * discountRate;
  const taxableAmount = Math.max(subtotal - discount, 0);
  const tax = taxableAmount * BASKET_TAX_RATE;
  const total = taxableAmount + tax;

  return {
    subtotal,
    discountRate,
    discount,
    tax,
    total
  };
}

function renderBasketPage() {
  const emptyCart = document.getElementById("empty-cart");
  const basketLayout = document.getElementById("basket-layout");
  const basketList = document.getElementById("basket-list");
  const promoInput = document.getElementById("promo-code");

  if (!emptyCart || !basketLayout || !basketList) return;

  const cart = getBasketCart().filter(item => Number(item.qty) > 0);
  const savedPromoCode = normalizePromoCode(activePromoCode);

  if (promoInput) {
    promoInput.value = savedPromoCode;
  }

  if (cart.length === 0) {
    emptyCart.classList.remove("basket-hidden");
    basketLayout.classList.add("basket-hidden");
    basketList.innerHTML = "";
    setText("basket-subtotal", "$0.00");
    setText("basket-tax", "$0.00");
    setText("basket-total", "$0.00");
    updateDiscountRow("", 0);
    setPromoMessage("");
    updatePromoUi(false);
    return;
  }

  emptyCart.classList.add("basket-hidden");
  basketLayout.classList.remove("basket-hidden");

  basketList.innerHTML = cart.map(renderBasketItem).join("");

  const summary = calculateBasketSummary(cart, savedPromoCode);

  setText("basket-subtotal", formatPrice(summary.subtotal));
  setText("basket-tax", formatPrice(summary.tax));
  setText("basket-total", formatPrice(summary.total));
  updateDiscountRow(savedPromoCode, summary.discount);

  if (savedPromoCode && summary.discount > 0) {
    setPromoMessage("Promo code applied successfully!", "success");
    updatePromoUi(true);
  } else {
    setPromoMessage("");
    updatePromoUi(false);
  }
}

function renderBasketItem(item) {
  const image = normalizeAssetPath(item.image);
  const category = item.category || "Electronics";
  const itemTotal = Number(item.price) * Number(item.qty);
  const isDecreaseDisabled = Number(item.qty) <= 1;

  return `
        <article class="basket-item">
            <img class="basket-item-image" src="${image}" alt="${item.name}">

            <div class="basket-item-info">
                <h3 class="basket-item-name">${item.name}</h3>
                <p class="basket-item-category">${category}</p>

                <div class="basket-qty">
                    <button class="basket-qty-btn${isDecreaseDisabled ? " basket-qty-btn-disabled" : ""}" type="button" data-action="decrease" data-id="${item.id}" ${isDecreaseDisabled ? 'disabled aria-disabled="true"' : ""}>-</button>
                    <span class="basket-qty-value">${item.qty}</span>
                    <button class="basket-qty-btn" type="button" data-action="increase" data-id="${item.id}">+</button>
                </div>
            </div>

            <div class="basket-item-side">
                <button class="basket-remove" type="button" data-action="remove" data-id="${item.id}">&times;</button>

                <div class="basket-item-price-block">
                    <p class="basket-item-price">${formatPrice(itemTotal)}</p>
                    <p class="basket-item-each">${formatPrice(item.price)} each</p>
                </div>
            </div>
        </article>
    `;
}

function handlePromoKeydown(event) {
  if (event.key !== "Enter") return;

  event.preventDefault();
  applyPromoCode();
}

function applyPromoCode() {
  const promoInput = document.getElementById("promo-code");
  if (!promoInput) return;

  const enteredCode = normalizePromoCode(promoInput.value);

  if (!enteredCode) {
    activePromoCode = "";
    renderBasketPage();
    setPromoMessage("Promo code removed.", "info");
    updatePromoUi(false);
    return;
  }

  const discountRate = getPromoRate(enteredCode);

  if (!discountRate) {
    setPromoMessage("Promo code is invalid.", "error");
    return;
  }

  activePromoCode = enteredCode;
  renderBasketPage();
}

function handleBasketActions(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const action = button.dataset.action;
  const id = button.dataset.id;

  const cart = getBasketCart();
  const item = cart.find(product => product.id === id);

  if (!item) return;

  if (action === "increase") {
    item.qty = Number(item.qty) + 1;
  }

  if (action === "decrease") {
    if (Number(item.qty) <= 1) return;
    item.qty = Number(item.qty) - 1;
  }

  let nextCart = cart.filter(product => product.qty > 0);

  if (action === "remove") {
    nextCart = cart.filter(product => product.id !== id);
  }

  saveBasketCart(nextCart);
  renderBasketPage();
}


