let allProducts = [];

// Navigation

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

// Burger menu

function initBurgerMenu() {
  const burger = document.getElementById("burger-btn");
  const nav = document.querySelector(".nav");

  if (!burger || !nav) return;

  burger.addEventListener("click", () => {
    burger.classList.toggle("active");
    nav.classList.toggle("open");
  });

  nav.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      burger.classList.remove("active");
      nav.classList.remove("open");
    });
  });
}

// Nav

function setupNavigation() {
  document.querySelectorAll(".nav a").forEach(link => {
    link.addEventListener("click", (e) => {
      e.preventDefault();

      const id = link.getAttribute("href").replace("#", "");

      if (isIndexPage()) {
        showSection(id);
        window.location.hash = id;
      } else {
        window.location.href = `index.html#${id}`;
      }

      const burger = document.getElementById("burger-btn");
      const nav = document.querySelector(".nav");

      if (burger && nav) {
        burger.classList.remove("active");
        nav.classList.remove("open");
      }
    });
  });
}

// Header/footer

fetch("/header.html")
  .then(res => res.text())
  .then(html => {
    const header = document.getElementById("header");
    if (!header) return;

    header.innerHTML = html;

    setupNavigation();
    initBurgerMenu();        // 👈 ВАЖНО
    updateCartBadge();
    initFilter();
    initCustomSelect();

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

// Products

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

function loadProducts() {
  fetch("/data/products.json")
    .then(res => res.json())
    .then(products => {
      allProducts = products;

      updateProductsCount(products);
      renderProducts(products);
      renderDeals(products);
    })
    .catch(err => console.error("Ошибка загрузки товаров:", err));
}

function updateProductsCount(products) {
  const el = document.getElementById("products-count");
  if (el) el.textContent = `${products.length} products`;
}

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
      <span class="reviews">(${product.rating.value})</span>
    </p>

    <div class="price-row">
      <p class="price">${product.price.formatted}</p>
      <p class="category">${product.category.main}</p>
    </div>
  `;

  card.addEventListener("click", () => {
    window.location.href = `cart.html?id=${product.id}`;
  });

  return card;
}

function renderList(products, containerId, options = {}) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = "";

  products.forEach(product => {
    container.appendChild(createProductCard(product, options));
  });
}

function renderProducts(products) {
  updateProductsCount(products);
  renderList(products, "products-list");
}

function renderDeals(products) {
  const deals = products.slice(0, 4);
  renderList(deals, "deals-list", { sale: true });
}

// Custom select

function initCustomSelect() {
  const select = document.querySelector(".custom-select");
  if (!select) return;

  const selected = select.querySelector(".selected");
  const options = select.querySelector(".options");
  const items = select.querySelectorAll(".option");

  selected.addEventListener("click", () => {
    options.style.display =
      options.style.display === "block" ? "none" : "block";
  });

  items.forEach(item => {
    item.addEventListener("click", () => {
      items.forEach(i => i.classList.remove("selected"));
      item.classList.add("selected");

      selected.textContent = item.textContent;
      options.style.display = "none";

      let sorted = [...allProducts];
      const value = item.textContent.trim();

      switch (value) {
        case "Name (A - Z)":
          sorted.sort((a, b) => a.name.localeCompare(b.name));
          break;
        case "Name (Z - A)":
          sorted.sort((a, b) => b.name.localeCompare(a.name));
          break;
        case "Price (Low to High)":
          sorted.sort((a, b) => a.price.current - b.price.current);
          break;
        case "Price (High to Low)":
          sorted.sort((a, b) => b.price.current - a.price.current);
          break;
      }

      renderProducts(sorted);
    });
  });

  document.addEventListener("click", (e) => {
    if (!select.contains(e.target)) {
      options.style.display = "none";
    }
  });
}

// Cart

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

// Filter

function initFilter() {
  const minRange = document.getElementById("minPrice");
  const maxRange = document.getElementById("maxPrice");

  if (!minRange || !maxRange) return;

  const filterBtn = document.getElementById("filter-toggle");
  const filterBar = document.querySelector(".filter-bar");
  const overlay = document.getElementById("filter-overlay");
  const closeBtn = document.getElementById("filter-close");

  const checkboxes = document.querySelectorAll('.checkbox-container input');
  const clearBtn = document.querySelector(".clear-button button");

  function openFilter() {
    filterBar.classList.add("active");
    overlay.classList.add("active");
    document.body.style.overflow = "hidden";
  }

  function closeFilter() {
    filterBar.classList.remove("active");
    overlay.classList.remove("active");
    document.body.style.overflow = "";
  }

  function updateRange() {
    let min = parseInt(minRange.value);
    let max = parseInt(maxRange.value);

    if (min > max - 50) minRange.value = max - 50;
    if (max < min + 50) maxRange.value = min + 50;

    const percentMin = (min / minRange.max) * 100;
    const percentMax = (max / maxRange.max) * 100;

    const range = document.querySelector(".range-wrapper");

    if (range) {
      range.style.background = `
        linear-gradient(
          to right,
          #e5e7eb 0%,
          #e5e7eb ${percentMin}%,
          #000 ${percentMin}%,
          #000 ${percentMax}%,
          #e5e7eb ${percentMax}%,
          #e5e7eb 100%
        )
      `;
    }
  }

  function applyFilters() {
    let filtered = [...allProducts];

    const min = parseInt(minRange.value);
    const max = parseInt(maxRange.value);

    filtered = filtered.filter(p =>
      p.price.current >= min && p.price.current <= max
    );

    const r5 = checkboxes[0].checked;
    const r4 = checkboxes[1].checked;
    const r3 = checkboxes[2].checked;

    filtered = filtered.filter(p => {
      const r = p.rating.value;

      if (!r5 && !r4 && !r3) return true;
      if (r5 && r >= 5) return true;
      if (r4 && r >= 4) return true;
      if (r3 && r >= 3) return true;

      return false;
    });

    renderProducts(filtered);
  }

  if (filterBtn) filterBtn.addEventListener("click", openFilter);
  if (overlay) overlay.addEventListener("click", closeFilter);
  if (closeBtn) closeBtn.addEventListener("click", closeFilter);

  minRange.addEventListener("input", () => {
    updateRange();
    applyFilters();
  });

  maxRange.addEventListener("input", () => {
    updateRange();
    applyFilters();
  });

  checkboxes.forEach(cb => {
    cb.addEventListener("change", applyFilters);
  });

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      minRange.value = minRange.min;
      maxRange.value = maxRange.max;

      checkboxes.forEach(cb => cb.checked = false);

      updateRange();
      applyFilters();
    });
  }

  updateRange();
}

// Init

document.addEventListener("DOMContentLoaded", loadProducts);