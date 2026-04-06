let allProducts = [];

/* ================= NAVIGATION ================= */

function showSection(id = "products") {
  const sections = document.querySelectorAll(".page-section");
  let found = false;

  sections.forEach(section => {
    if (section.id === id) {
      section.style.display = "block";
      found = true;
    } else {
      section.style.display = "none";
    }
  });

  if (!found) {
    const home = document.getElementById("products");
    if (home) home.style.display = "block";
  }

  window.scrollTo(0, 0);
}

function isIndexPage() {
  return (
    window.location.pathname.endsWith("index.html") ||
    window.location.pathname === "/" ||
    window.location.pathname === ""
  );
}

function setupNavigation() {
  document.querySelectorAll(".nav a").forEach(link => {
    link.addEventListener("click", (e) => {
      e.preventDefault();

      const id = link.getAttribute("href").replace("#", "");

      if (isIndexPage()) {
        showSection(id);
        window.location.hash = id;
      } else {
        window.location.href = `/index.html#${id}`;
      }
    });
  });
}

/* ================= HEADER / FOOTER ================= */

fetch("/header.html")
  .then(res => res.text())
  .then(html => {
    const header = document.getElementById("header");
    if (!header) return;

    header.innerHTML = html;

    setupNavigation();
    updateCartBadge();

    if (isIndexPage()) {
      showSection(window.location.hash.replace("#", ""));
    }
  });

fetch("/footer.html")
  .then(res => res.text())
  .then(html => {
    const footer = document.getElementById("footer");
    if (footer) footer.innerHTML = html;
  });

window.addEventListener("hashchange", () => {
  if (isIndexPage()) {
    showSection(window.location.hash.replace("#", ""));
  }
});

/* ================= STARS ================= */

function renderStars(rating) {
  const max = 5;
  let html = "";

  for (let i = 1; i <= max; i++) {
    let fill = 0;

    if (rating >= i) fill = 100;
    else if (rating > i - 1) fill = (rating - (i - 1)) * 100;

    html += `
      <span class="star">
        <span class="star-fill" style="width:${fill}%">★</span>
        <span class="star-empty">★</span>
      </span>
    `;
  }

  return html;
}

/* ================= PRODUCTS ================= */

function loadProducts() {
  fetch("/data/products.json")
    .then(res => res.json())
    .then(products => {
      allProducts = products;

      updateProductsCount(products);

      renderProducts(products);
      renderDeals(products);

      initSort();
    })
    .catch(err => console.error("Ошибка загрузки товаров:", err));
}

function updateProductsCount(products) {
  const el = document.getElementById("products-count");
  if (el) el.textContent = `${products.length} products`;
}

/* ================= PRODUCT CARD ================= */

function createProductCard(product, options = {}) {
  const card = document.createElement("div");
  card.classList.add("product-card");

  const badge = options.sale
    ? `<div class="badge-sale">SALE 20%</div>`
    : "";

  card.innerHTML = `
    ${badge}

    <img src="${product.media.mainImage}" alt="${product.name}">
    <h3>${product.name}</h3>

    <p class="rating">
      <span class="stars">${renderStars(product.rating.value)}</span>
      <span class="reviews">(${product.rating.reviewsCount})</span>
    </p>

    <div class="price-row">
      <p class="price">${product.price.formatted}</p>
      <p class="category">${product.category.main}</p>
    </div>
  `;

  card.addEventListener("click", () => {
    window.location.href = `/cart.html?id=${product.id}`;
  });

  return card;
}

/* ================= RENDER ================= */

function renderList(products, containerId, options = {}) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = "";

  products.forEach(product => {
    container.appendChild(createProductCard(product, options));
  });
}

function renderProducts(products) {
  renderList(products, "products-list");
}

function renderDeals(products) {
  const deals = products.slice(0, 4);
  renderList(deals, "deals-list", { sale: true });
}

/* ================= SORT ================= */

function initSort() {
  const select = document.getElementById("sort-select");
  if (!select) return;

  select.addEventListener("change", () => {
    let sorted = [...allProducts];

    switch (select.value) {
      case "az":
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;

      case "za":
        sorted.sort((a, b) => b.name.localeCompare(a.name));
        break;

      case "price-low":
        sorted.sort((a, b) => a.price.current - b.price.current);
        break;

      case "price-high":
        sorted.sort((a, b) => b.price.current - a.price.current);
        break;
    }

    renderProducts(sorted);
  });
}

/* ================= CART ================= */

function getCart() {
  return JSON.parse(localStorage.getItem("cart")) || [];
}

function getCartCount() {
  return getCart().reduce((sum, item) => sum + item.qty, 0);
}

function updateCartBadge() {
  const badge = document.getElementById("cart-badge");
  if (!badge) return;

  const count = getCartCount();

  badge.textContent = count;
  badge.classList.toggle("hidden", count === 0);
}

/* ================= INIT ================= */

document.addEventListener("DOMContentLoaded", loadProducts);