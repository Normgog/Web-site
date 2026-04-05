function showSection(id) {
  if (!id) id = "products";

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
  const links = document.querySelectorAll(".nav a");

  links.forEach(link => {
    link.addEventListener("click", (e) => {
      e.preventDefault();

      const id = link.getAttribute("href").replace("#", "");

      if (isIndexPage()) {
        showSection(id);
        window.location.hash = id;
      } else {
        window.location.href = `./index.html#${id}`;
      }
    });
  });
}

/* =========================
   HEADER / FOOTER
========================= */
fetch("./header.html")
  .then(res => res.text())
  .then(data => {
    const header = document.getElementById("header");
    if (!header) return;

    header.innerHTML = data;

    setupNavigation();
    updateCartBadge();

    if (isIndexPage()) {
      const currentHash = window.location.hash.replace("#", "");
      showSection(currentHash);
    }
  });

fetch("./footer.html")
  .then(res => res.text())
  .then(data => {
    const footer = document.getElementById("footer");
    if (!footer) return;

    footer.innerHTML = data;
  });

window.addEventListener("hashchange", () => {
  if (isIndexPage()) {
    const id = window.location.hash.replace("#", "");
    showSection(id);
  }
});

/* =========================
   STARS
========================= */
function renderStars(rating) {
  const maxStars = 5;

  let starsHTML = "";

  for (let i = 1; i <= maxStars; i++) {
    let fill = 0;

    if (rating >= i) {
      fill = 100;
    } else if (rating > i - 1) {
      fill = (rating - (i - 1)) * 100;
    }

    starsHTML += `
      <span class="star">
        <span class="star-fill" style="width:${fill}%">★</span>
        <span class="star-empty">★</span>
      </span>
    `;
  }

  return starsHTML;
}

/* =========================
   PRODUCTS LIST
========================= */
function loadProducts() {
  fetch("./data/products.json")
    .then(res => res.json())
    .then(products => {
      const container = document.getElementById("products-list");

      if (!container) return;

      container.innerHTML = "";

      products.forEach(product => {
        const card = document.createElement("div");
        card.classList.add("product-card");

        card.innerHTML = `
          <img src="${product.media.mainImage}" alt="${product.name}">
          <h3>${product.name}</h3>

          <p class="rating">
            <span class="stars">
              ${renderStars(product.rating.value)}
            </span>
            <span class="reviews">(${product.rating.reviewsCount})</span>
          </p>

          <div class="price-row">
            <p class="price">${product.price.formatted}</p>
            <p class="category">${product.category.main}</p>
          </div>
        `;


        card.addEventListener("click", () => {
          window.location.href = `./cart.html?id=${product.id}`;
        });

        container.appendChild(card);
      });
    })
    .catch(err => console.error("Ошибка загрузки товаров:", err));
}

document.addEventListener("DOMContentLoaded", () => {
  loadProducts();
});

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

  if (count > 0) {
    badge.textContent = count;
    badge.classList.remove("hidden");
  } else {
    badge.textContent = "0";
    badge.classList.add("hidden");
  }
}
