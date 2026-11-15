function isIndexPage() {
  return window.location.pathname.endsWith("index.html") || window.location.pathname.endsWith("/");
}

function showSection(id = "products") {
  if (!document.getElementById(id)?.classList.contains("page-section")) id = "products";
  document.querySelectorAll(".page-section").forEach(section => {
    section.style.display = section.id === id ? "block" : "none";
  });
  window.scrollTo(0, 0);
  window.dispatchEvent(new CustomEvent("shop:section-change", { detail: id }));
}

function setupNavigation() {
  document.querySelectorAll('#header a[href^="#"]').forEach(link => {
    link.addEventListener("click", event => {
      event.preventDefault();
      const id = link.getAttribute("href").slice(1);
      if (isIndexPage()) {
        showSection(id);
        window.location.hash = id;
      } else window.location.href = `index.html#${id}`;
      document.getElementById("burger-btn")?.classList.remove("active");
      document.getElementById("burger-btn")?.setAttribute("aria-expanded", "false");
      document.querySelector(".nav")?.classList.remove("open");
    });
  });

  document.getElementById("search-toggle")?.addEventListener("click", () => {
    if (!isIndexPage()) {
      window.location.href = "index.html?focus=search";
      return;
    }
    showSection("products");
    window.location.hash = "products";
    window.requestAnimationFrame(() => document.getElementById("catalog-search")?.focus());
  });

  const burger = document.getElementById("burger-btn");
  const nav = document.querySelector(".nav");
  burger?.addEventListener("click", () => {
    const open = burger.classList.toggle("active");
    burger.setAttribute("aria-expanded", String(open));
    nav?.classList.toggle("open", open);
  });
}

async function loadFragment(id) {
  try {
    const response = await fetch(`${id}.html`);
    if (!response.ok) throw new Error(`Unable to load ${id}`);
    const container = document.getElementById(id);
    if (!container) return;
    container.innerHTML = await response.text();
    if (id === "header") {
      setupNavigation();
      updateAccountLink();
      updateCartBadge();
    }
  } catch (error) {
    console.error(error.message);
  }
}

function renderStars(rating) {
  const value = Math.max(0, Math.min(5, Number(rating) || 0));
  return Array.from({ length: 5 }, (_, index) => {
    const fill = Math.max(0, Math.min(100, (value - index) * 100));
    return `<span class="star" aria-hidden="true"><span class="star-fill" style="width:${fill}%">★</span><span class="star-empty">★</span></span>`;
  }).join("");
}

function createProductCard(product) {
  const card = document.createElement("a");
  card.className = "product-card";
  card.href = `cart.html?id=${encodeURIComponent(product.id)}`;
  const image = document.createElement("img");
  image.src = product.media.mainImage;
  image.alt = product.name;
  image.loading = "lazy";
  image.addEventListener("error", () => { image.src = "data/image-unavailable.svg"; }, { once: true });
  const title = document.createElement("h3");
  title.textContent = product.name;
  const rating = document.createElement("p");
  rating.className = "rating";
  rating.setAttribute("aria-label", `Rating: ${product.rating.value} out of 5`);
  rating.innerHTML = `<span class="stars">${renderStars(product.rating.value)}</span> <span class="reviews">(${product.rating.value})</span>`;
  const row = document.createElement("div");
  row.className = "price-row";
  const price = document.createElement("p");
  price.className = "price";
  price.textContent = product.price.formatted;
  const category = document.createElement("p");
  category.className = "category";
  category.textContent = product.category.main;
  row.append(price, category);
  card.append(image, title, rating, row);
  return card;
}

function renderList(products, containerId) {
  const container = document.getElementById(containerId);
  if (container) container.replaceChildren(...products.map(createProductCard));
}

function updateAccountLink() {
  const link = document.getElementById("account-link");
  if (!link) return;
  const session = window.ShopSession.state();
  const file = window.location.pathname.split("/").pop() || "index.html";
  link.href = session.status === "guest"
    ? window.ShopSession.loginUrl(file === "account.html" ? "basket.html" : `${file}${window.location.search}`)
    : "account.html";
  const label = session.user ? `Account: ${session.user.email}` : session.status === "guest" ? "Sign in" : "Account";
  link.setAttribute("aria-label", label);
  link.title = label;
}

function updateCartBadge() {
  const badge = document.getElementById("cart-badge");
  if (!badge) return;
  const count = window.ShopSession.isAuthenticated() ? window.ShopCart.state().cart?.total_quantity || 0 : 0;
  badge.textContent = count;
  badge.classList.toggle("hidden", count === 0);
}

function refreshSessionCart() {
  updateAccountLink();
  updateCartBadge();
  if (window.ShopSession.isAuthenticated()) window.ShopCart.refresh().catch(() => {});
}

window.addEventListener("shop:session-change", refreshSessionCart);
window.addEventListener("shop:cart-change", updateCartBadge);
window.addEventListener("focus", () => {
  if (window.ShopSession.isAuthenticated()) window.ShopCart.refresh().catch(() => {});
});
window.addEventListener("pageshow", event => {
  if (event.persisted) window.location.reload();
});
window.addEventListener("hashchange", () => {
  if (isIndexPage()) showSection(window.location.hash.slice(1));
});
document.addEventListener("DOMContentLoaded", () => {
  loadFragment("header");
  loadFragment("footer");
  if (isIndexPage()) showSection(window.location.hash.slice(1));
  window.ShopSession.ready().then(refreshSessionCart);
});
