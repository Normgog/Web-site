let productData = null;
let activeSlide = 0;

function setProductStatus(text, retry = false) {
  const status = document.getElementById("product-status");
  status.hidden = false;
  status.replaceChildren();
  const message = document.createElement("p");
  message.textContent = text;
  status.append(message);
  if (retry) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Try again";
    button.addEventListener("click", initProductPage);
    status.append(button);
  }
  const link = document.createElement("a");
  link.href = "index.html#products";
  link.textContent = "Back to products";
  status.append(link);
}

async function initProductPage() {
  const id = new URLSearchParams(window.location.search).get("id");
  document.getElementById("product-content").hidden = true;
  document.querySelector(".recommended-products").hidden = true;
  if (!id) {
    setProductStatus("Choose a product from the catalog.");
    return;
  }
  setProductStatus("Loading product…");
  try {
    const [rawProduct, details] = await Promise.all([
      window.ProductData.findProduct(id),
      window.ProductData.loadDetails()
    ]);
    productData = window.ProductData.adapt(rawProduct, details);
    if (id !== rawProduct.id) {
      const url = new URL(window.location.href);
      url.searchParams.set("id", rawProduct.id);
      window.history.replaceState(null, "", url);
    }
    renderProduct(productData);
    initQuantity(productData);
    initAddToCart(productData);
    document.getElementById("product-status").hidden = true;
    document.getElementById("product-content").hidden = false;
    document.title = `${productData.name} | TechStore`;
    loadRecommendations(productData, details);
  } catch (error) {
    setProductStatus(error.message, error.status !== 404);
  }
}

function renderProduct(product) {
  document.getElementById("product-title").textContent = product.name;
  const breadcrumbs = document.getElementById("breadcrumbs");
  breadcrumbs.replaceChildren();
  product.category.breadcrumbs.forEach((text, index, items) => {
    if (index) {
      const separator = document.createElement("span");
      separator.className = "breadcrumb-separator";
      separator.textContent = "›";
      breadcrumbs.append(separator);
    }
    const item = document.createElement(index === 0 ? "a" : "span");
    item.className = index === items.length - 1 ? "breadcrumb-current" : "breadcrumb-link";
    item.textContent = text;
    if (index === 0) item.href = "index.html#products";
    breadcrumbs.append(item);
  });

  if (!product.media.gallery.length) product.media.gallery = [product.media.mainImage];
  const thumbnails = product.media.gallery.map((url, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "thumbnail-button";
    button.setAttribute("aria-label", `Show image ${index + 1}`);
    const image = document.createElement("img");
    image.src = url;
    image.alt = `${product.name}, image ${index + 1}`;
    image.className = "mini-image";
    image.addEventListener("error", () => { image.src = "data/image-unavailable.svg"; }, { once: true });
    button.append(image);
    button.addEventListener("click", () => updatePhoto(index));
    return button;
  });
  document.getElementById("mini-images").replaceChildren(...thumbnails);
  const mainImage = document.getElementById("main-image");
  mainImage.onerror = () => {
    mainImage.onerror = null;
    mainImage.src = "data/image-unavailable.svg";
  };
  mainImage.alt = product.name;
  updatePhoto(0);

  document.getElementById("product-rating_stars").innerHTML = renderStars(product.rating.value);
  document.getElementById("product-rating_stars").setAttribute("aria-label", `Rating: ${product.rating.value} out of 5`);
  document.getElementById("product-rating_value").textContent = `(${product.rating.value})`;
  document.getElementById("product-priceCount").textContent = product.price.formatted;
  document.getElementById("product-stock").textContent = product.stockQuantity > 0
    ? `In stock: ${product.stockQuantity}` : "Out of stock";
  document.getElementById("product-description_text").textContent = product.description;

  const highlights = document.getElementById("product-highlights");
  highlights.replaceChildren();
  highlights.closest(".product-highlights").hidden = !Object.keys(product.highlights).length;
  const list = document.createElement("ul");
  Object.entries(product.highlights).forEach(([key, value]) => {
    const item = document.createElement("li");
    const label = document.createElement("strong");
    label.textContent = `${key.replace(/([A-Z])/g, " $1").replace(/^./, character => character.toUpperCase())}: `;
    item.append(label, document.createTextNode(String(value)));
    list.append(item);
  });
  highlights.append(list);
  initAccordion(product);
}

async function loadRecommendations(product, details) {
  const section = document.querySelector(".recommended-products");
  section.hidden = true;
  try {
    const page = await window.ShopApi.listProducts({ limit: 4, sort_by: "title", order: "asc" });
    const products = page.items.filter(item => item.id !== product.id).slice(0, 3);
    renderList(products.map(item => window.ProductData.adapt(item, details)), "recommended-list");
    section.hidden = !products.length;
  } catch {
    // Recommendations are optional; a failed request must not hide the current product.
    section.hidden = true;
  }
}

function initAccordion(product) {
  const specs = product.sections.find(section => section.title === "Technical Specifications");
  const accordion = document.querySelector(".product-specs-accordion");
  accordion.hidden = !specs?.content?.length;
  if (accordion.hidden) return;
  const content = document.getElementById("accordion-content");
  content.replaceChildren(...specs.content.map(item => {
    const row = document.createElement("div");
    row.className = "spec-row";
    const label = document.createElement("span");
    label.className = "spec-label";
    label.textContent = item.label;
    const value = document.createElement("span");
    value.className = "spec-value";
    value.textContent = item.value;
    row.append(label, value);
    return row;
  }));
  const button = document.getElementById("accordion-toggle");
  button.setAttribute("aria-expanded", "false");
  button.onclick = () => {
    const open = content.classList.toggle("active");
    button.setAttribute("aria-expanded", String(open));
    button.querySelector(".accordion-icon").classList.toggle("rotate", open);
  };
}

function initQuantity(product) {
  const minus = document.getElementById("minus-btn");
  const plus = document.getElementById("plus-btn");
  const value = document.getElementById("qty-value");
  let quantity = product.stockQuantity > 0 ? 1 : 0;
  function update() {
    value.textContent = quantity;
    minus.disabled = quantity <= 1;
    plus.disabled = quantity >= product.stockQuantity;
    document.querySelector(".add-to-cart-btn").disabled = product.stockQuantity <= 0;
  }
  plus.onclick = () => { quantity = Math.min(product.stockQuantity, quantity + 1); update(); };
  minus.onclick = () => { quantity = Math.max(1, quantity - 1); update(); };
  update();
}

function updatePhoto(index) {
  if (!productData) return;
  activeSlide = index;
  document.getElementById("main-image").src = productData.media.gallery[index];
  document.querySelectorAll(".thumbnail-button").forEach((button, position) => {
    button.querySelector("img").classList.toggle("active", position === index);
    button.setAttribute("aria-pressed", String(position === index));
  });
}

function changeSlide(direction) {
  if (!productData) return;
  const count = productData.media.gallery.length;
  updatePhoto((activeSlide + direction + count) % count);
}

function initAddToCart(product) {
  const feedback = document.getElementById("cart-feedback");
  feedback.textContent = "";
  document.querySelector(".add-to-cart-btn").onclick = () => {
    const quantity = Number(document.getElementById("qty-value").textContent);
    const cart = getCart();
    const matches = item => item.id === product.id || (product.legacyId && item.id === product.legacyId);
    const existingQuantity = cart.filter(matches).reduce((sum, item) => sum + Math.max(0, Number(item.qty) || 0), 0);
    if (quantity <= 0 || existingQuantity + quantity > product.stockQuantity) {
      feedback.textContent = `Only ${product.stockQuantity} items are available, including items already in your cart.`;
      return;
    }
    const item = {
      id: product.id, name: product.name, price: product.price.current,
      formattedPrice: product.price.formatted, image: product.media.mainImage,
      category: product.category.main, qty: existingQuantity + quantity
    };
    try {
      localStorage.setItem("cart", JSON.stringify([...cart.filter(entry => !matches(entry)), item]));
      updateCartBadge();
      feedback.textContent = "Added to cart.";
    } catch { feedback.textContent = "Unable to save your cart. Please check your browser storage settings."; }
  };
}

document.addEventListener("DOMContentLoaded", initProductPage);
