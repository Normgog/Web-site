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
        window.location.href = `/index.html#${id}`;
      }
    });
  });
}


fetch("/header.html")
  .then(res => res.text())
  .then(data => {
    const header = document.getElementById("header");
    if (!header) return;

    header.innerHTML = data;

    setupNavigation();

    if (isIndexPage()) {
      const currentHash = window.location.hash.replace("#", "");
      showSection(currentHash);
    }
  });


window.addEventListener("hashchange", () => {
  if (isIndexPage()) {
    const id = window.location.hash.replace("#", "");
    showSection(id);
  }
});


fetch("/footer.html")
  .then(res => res.text())
  .then(data => {
    const footer = document.getElementById("footer");
    if (!footer) return;

    footer.innerHTML = data;
  });