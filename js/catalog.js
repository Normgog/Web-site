(function () {
  "use strict";

  const state = { page: 1, limit: 6, sort_by: "title", order: "asc" };
  let activeRequest;
  let debounceTimer;
  let dealsLoaded = false;
  let dealsLoading = false;

  function message(container, text, retry) {
    const block = document.createElement("div");
    block.className = "api-message";
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    block.append(paragraph);
    if (retry) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Try again";
      button.addEventListener("click", retry);
      block.append(button);
    }
    container.replaceChildren(block);
  }

  function renderPagination(meta) {
    const navigation = document.getElementById("catalog-pagination");
    navigation.replaceChildren();
    navigation.hidden = meta.total_pages <= 1;
    if (navigation.hidden) return;
    const previous = document.createElement("button");
    previous.type = "button";
    previous.textContent = "Previous";
    previous.disabled = meta.current_page <= 1;
    previous.addEventListener("click", () => changePage(meta.current_page - 1));
    const label = document.createElement("span");
    label.textContent = `Page ${meta.current_page} of ${meta.total_pages}`;
    const next = document.createElement("button");
    next.type = "button";
    next.textContent = "Next";
    next.disabled = meta.current_page >= meta.total_pages;
    next.addEventListener("click", () => changePage(meta.current_page + 1));
    navigation.append(previous, label, next);
  }

  function changePage(page) {
    state.page = page;
    loadProducts();
    document.getElementById("products-count").scrollIntoView({ block: "start" });
  }

  async function loadProducts() {
    activeRequest?.abort();
    const controller = new AbortController();
    activeRequest = controller;
    const list = document.getElementById("products-list");
    const count = document.getElementById("products-count");
    list.setAttribute("aria-busy", "true");
    count.textContent = "Loading products…";
    document.getElementById("catalog-pagination").hidden = true;
    message(list, "Loading products…");
    try {
      const [page, details] = await Promise.all([
        window.ShopApi.listProducts({ ...state }, { signal: controller.signal }),
        window.ProductData.loadDetails()
      ]);
      if (controller.signal.aborted) return;
      if (page.meta.total_pages > 0 && state.page > page.meta.total_pages) {
        state.page = page.meta.total_pages;
        return loadProducts();
      }
      const total = page.meta.total_items;
      count.textContent = `${total} ${total === 1 ? "product" : "products"}`;
      renderList(page.items.map(product => window.ProductData.adapt(product, details)), "products-list");
      if (!page.items.length) message(list, "No products match your search. Try changing the filters.");
      renderPagination(page.meta);
    } catch (error) {
      if (controller.signal.aborted) return;
      count.textContent = "Products unavailable";
      message(list, error.message, loadProducts);
    } finally {
      if (activeRequest === controller) list.setAttribute("aria-busy", "false");
    }
  }

  // Cancel as soon as input changes, so an older response cannot overwrite new filters.
  function scheduleLoad() {
    state.page = 1;
    activeRequest?.abort();
    clearTimeout(debounceTimer);
    document.getElementById("catalog-pagination").hidden = true;
    debounceTimer = setTimeout(loadProducts, 300);
  }

  async function loadDeals() {
    if (dealsLoaded || dealsLoading) return;
    dealsLoading = true;
    const list = document.getElementById("deals-list");
    message(list, "Loading products…");
    try {
      const [page, details] = await Promise.all([
        window.ShopApi.listProducts({ limit: 4, sort_by: "price", order: "asc" }),
        window.ProductData.loadDetails()
      ]);
      renderList(page.items.map(product => window.ProductData.adapt(product, details)), "deals-list");
      if (!page.items.length) message(list, "No products available.");
      dealsLoaded = true;
    } catch (error) { message(list, error.message, loadDeals); }
    finally { dealsLoading = false; }
  }

  function initFilters() {
    const min = document.getElementById("minPrice");
    const max = document.getElementById("maxPrice");
    const ratings = [...document.querySelectorAll('input[name="min-rating"]')];
    function updateRange(changed) {
      if (Number(min.value) > Number(max.value)) {
        if (changed === min) max.value = min.value;
        else min.value = max.value;
      }
      document.getElementById("min-price-label").textContent = window.ProductData.money(Number(min.value));
      document.getElementById("max-price-label").textContent = window.ProductData.money(Number(max.value)) + (max.value === max.max ? "+" : "");
      const low = Number(min.value) / Number(min.max) * 100;
      const high = Number(max.value) / Number(max.max) * 100;
      document.querySelector(".range-wrapper").style.background = `linear-gradient(to right, #e5e7eb ${low}%, #000 ${low}%, #000 ${high}%, #e5e7eb ${high}%)`;
    }
    [min, max].forEach(input => input.addEventListener("input", () => {
      updateRange(input);
      state.min_price = min.value === min.min ? undefined : Number(min.value);
      state.max_price = max.value === max.max ? undefined : Number(max.value);
      scheduleLoad();
    }));
    ratings.forEach(input => input.addEventListener("change", () => {
      const selected = ratings.filter(item => item.checked).map(item => Number(item.value));
      state.min_rating = selected.length ? Math.min(...selected) : undefined;
      scheduleLoad();
    }));
    document.getElementById("clear-filters").addEventListener("click", () => {
      min.value = min.min;
      max.value = max.max;
      ratings.forEach(input => { input.checked = false; });
      document.getElementById("catalog-search").value = "";
      delete state.min_price;
      delete state.max_price;
      delete state.min_rating;
      delete state.search;
      updateRange();
      clearTimeout(debounceTimer);
      state.page = 1;
      loadProducts();
    });
    const bar = document.querySelector(".filter-bar");
    const overlay = document.getElementById("filter-overlay");
    const toggle = document.getElementById("filter-toggle");
    function toggleFilter(open) {
      bar.classList.toggle("active", open);
      overlay.classList.toggle("active", open);
      toggle.setAttribute("aria-expanded", String(open));
      document.body.style.overflow = open ? "hidden" : "";
      if (open) document.getElementById("filter-close").focus();
      else toggle.focus();
    }
    toggle.addEventListener("click", () => toggleFilter(true));
    document.getElementById("filter-close").addEventListener("click", () => toggleFilter(false));
    overlay.addEventListener("click", () => toggleFilter(false));
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && bar.classList.contains("active")) toggleFilter(false);
    });
    window.addEventListener("shop:section-change", () => {
      if (bar.classList.contains("active")) toggleFilter(false);
    });
    updateRange();
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!document.getElementById("products-list")) return;
    initFilters();
    document.getElementById("catalog-search").addEventListener("input", event => {
      state.search = event.target.value.trim() || undefined;
      scheduleLoad();
    });
    document.getElementById("catalog-sort").addEventListener("change", event => {
      [state.sort_by, state.order] = event.target.value.split(":");
      clearTimeout(debounceTimer);
      state.page = 1;
      loadProducts();
    });
    document.getElementById("catalog-limit").addEventListener("change", event => {
      state.limit = Number(event.target.value);
      clearTimeout(debounceTimer);
      state.page = 1;
      loadProducts();
    });
    window.addEventListener("shop:section-change", event => {
      if (event.detail === "deals") loadDeals();
    });
    if (window.location.hash === "#deals") loadDeals();
    if (new URLSearchParams(window.location.search).get("focus") === "search") {
      document.getElementById("catalog-search").focus();
    }
    loadProducts();
  });
})();
