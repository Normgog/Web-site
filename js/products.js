let productData = null;

/* =========================
   INIT
========================= */
document.addEventListener("DOMContentLoaded", initProductPage);

function initProductPage() {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id");

    if (!id) {
        document.body.innerHTML = "<h2>No product id</h2>";
        return;
    }

    fetch("data/products.json")
        .then(res => res.json())
        .then(products => {

            const product = products.find(p => p.id === id);

            if (!product) {
                document.body.innerHTML = "<h2>Product not found</h2>";
                return;
            }

            productData = product;

            renderProduct(product);
            renderRecommendations(product, products);
            initAccordion(product);
            initQuantity();
            initAddToCart(product);

        })
        .catch(err => {
            console.error("Error loading product:", err);
            document.body.innerHTML = "<h2>Loading error</h2>";
        });
}

/* =========================
   MAIN RENDER
========================= */
function renderProduct(product) {

    document.getElementById("product-title").textContent = product.name;

    /* breadcrumbs */
    document.getElementById("breadcrumbs").innerHTML =
        product.category.breadcrumbs
            .map((item, index, arr) => {
                const isLast = index === arr.length - 1;

                if (index === 0) {
                    return `<a class="breadcrumb-link breadcrumb-home" href="index.html#products">${item}</a>`;
                }

                return isLast
                    ? `<span class="breadcrumb-current">${item}</span>`
                    : `<span class="breadcrumb-link">${item}</span>`;
            })
            .join(`<span class="breadcrumb-separator"> › </span>`);

    /* main image */
    document.getElementById("main-image").src = product.media.mainImage;

    /* gallery */
    const miniImage = document.getElementById("mini-images");

    miniImage.innerHTML = product.media.gallery
        .map((imgUrl, index) => {
            const activeClass = index === 0 ? "active" : "";
            return `<img class="mini-image ${activeClass}" src="${imgUrl}" onclick="updatePhoto(this)">`;
        })
        .join("");

    /* rating */
    document.getElementById("product-rating_value").innerHTML =
        `(${product.rating.value})`;

    createStars(product.rating.value);

    document.getElementById("product-rating_reviewsCount").innerText =
        `Based on ${product.rating.reviewsCount} reviews`;

    /* price */
    document.getElementById("product-priceCount").innerHTML =
        product.price.formatted;

    document.getElementById("product-price_shipping").innerHTML =
        product.price.shipping;

    /* highlights */
    let htmlContent = "<ul>";

    for (const [key, value] of Object.entries(product.highlights)) {
        const label = key
            .replace(/([A-Z])/g, " $1")
            .replace(/^./, str => str.toUpperCase());

        htmlContent += `<li><strong>${label}:</strong> ${value}</li>`;
    }

    htmlContent += "</ul>";

    document.getElementById("product-highlights").innerHTML = htmlContent;

    /* description */
    document.getElementById("product-description_text").innerHTML =
        product.description;
}

function renderRecommendations(product, products) {
    const recommendationsList = document.getElementById("recommended-list");
    if (!recommendationsList) return;

    const getImagePath = path => path.startsWith("/") ? `.${path}` : path;

    const recommendedIds = product.relatedProducts || [];
    const recommendedProducts = recommendedIds
        .map(id => products.find(item => item.id === id))
        .filter(Boolean);

    recommendationsList.innerHTML = recommendedProducts
        .map(recommendedProduct => `
            <a class="recommended-card" href="cart.html?id=${recommendedProduct.id}">
                <img src="${getImagePath(recommendedProduct.media.mainImage)}" alt="${recommendedProduct.name}">
                <div class="recommended-card-content">
                    <h3>${recommendedProduct.name}</h3>
                    <div class="recommended-rating">
                        <span class="recommended-stars">★★★★★</span>
                        <span class="recommended-reviews">(${recommendedProduct.rating.reviewsCount})</span>
                    </div>
                    <div class="recommended-meta">
                        <p class="recommended-price">${recommendedProduct.price.formatted}</p>
                        <p class="recommended-category">${recommendedProduct.category.main.toUpperCase()}</p>
                    </div>
                </div>
            </a>
        `)
        .join("");
}

/* =========================
   ACCORDION
========================= */
function initAccordion(product) {

    const specsSection = product.sections.find(
        s => s.title === "Technical Specifications"
    );

    if (!specsSection) return;

    document.getElementById("accordion-title").innerText =
        specsSection.title;

    const accordionContent = document.getElementById("accordion-content");

    accordionContent.innerHTML = specsSection.content
        .map(item => `
            <div class="spec-row">
                <span class="spec-label">${item.label}</span>
                <span class="spec-value">${item.value}</span>
            </div>
        `)
        .join("");

    const btn = document.getElementById("accordion-toggle");

    btn.addEventListener("click", () => {
        accordionContent.classList.toggle("active");
        btn.querySelector(".accordion-icon").classList.toggle("rotate");
    });
}

/* =========================
   QUANTITY
========================= */
function initQuantity() {

    let currentQty = 1;

    const minusBtn = document.getElementById("minus-btn");
    const plusBtn = document.getElementById("plus-btn");
    const qtyValue = document.getElementById("qty-value");

    if (!minusBtn || !plusBtn || !qtyValue) return;

    plusBtn.addEventListener("click", () => {
        currentQty++;
        qtyValue.textContent = currentQty;
    });

    minusBtn.addEventListener("click", () => {
        if (currentQty > 1) {
            currentQty--;
            qtyValue.textContent = currentQty;
        }
    });
}

/* =========================
   STARS
========================= */
function createStars(rating, maxStars = 5) {

    const ratingEl = document.getElementById("product-rating_stars");
    if (!ratingEl) return;

    ratingEl.innerHTML = "";

    for (let i = 1; i <= maxStars; i++) {

        const star = document.createElement("span");

        if (i <= Math.floor(rating)) {
            star.textContent = "★";
            star.className = "star full";
        } else if (i - rating <= 0.5 && i - rating > 0) {
            star.textContent = "★";
            star.className = "star half";
        } else {
            star.textContent = "★";
            star.className = "star empty";
        }

        ratingEl.appendChild(star);
    }
}

/* =========================
   GALLERY
========================= */
function updatePhoto(element) {

    if (element.classList.contains("active")) return;

    document.getElementById("main-image").src = element.src;

    document.querySelectorAll(".mini-image")
        .forEach(img => img.classList.remove("active"));

    element.classList.add("active");
}

function changeSlide(direction) {

    const thumbnails = document.querySelectorAll(".mini-image");

    let currentIndex = 0;

    thumbnails.forEach((img, index) => {
        if (img.classList.contains("active")) {
            currentIndex = index;
        }
    });

    let newIndex = currentIndex + direction;

    if (newIndex >= thumbnails.length) newIndex = 0;
    if (newIndex < 0) newIndex = thumbnails.length - 1;

    updatePhoto(thumbnails[newIndex]);
}
function initAddToCart(product) {
    const addBtn = document.querySelector(".add-to-cart-btn");
    const qtyValue = document.getElementById("qty-value");

    if (!addBtn || !qtyValue) return;

    addBtn.addEventListener("click", () => {
        const qty = Number(qtyValue.textContent) || 1;

        const cart = JSON.parse(localStorage.getItem("cart")) || [];

        const existingItem = cart.find(item => item.id === product.id);

        if (existingItem) {
            existingItem.qty += qty;
        } else {
            cart.push({
                id: product.id,
                name: product.name,
                price: product.price.current,
                formattedPrice: product.price.formatted,
                image: product.media.mainImage,
                category: product.category.main,
                qty: qty
            });
        }

        localStorage.setItem("cart", JSON.stringify(cart));

        if (typeof updateCartBadge === "function") {
            updateCartBadge();
        }
    });
}
