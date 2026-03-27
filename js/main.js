function showSection(id) {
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
    const home = document.getElementById("productss");
    if (home) home.style.display = "block";
  }
}

fetch("/header.html")
  .then(res => res.text())
  .then(data => {
    document.getElementById("header").innerHTML = data;
    
    const currentHash = window.location.hash.replace("#", "");
    showSection(currentHash);

    document.querySelectorAll(".nav a").forEach(link => {
      link.onclick = (e) => {
        const id = link.getAttribute("href").replace("#", "");
        showSection(id);
      };
    });
  });

window.addEventListener("hashchange", () => {
  const id = window.location.hash.replace("#", "");
  showSection(id);
});

fetch("/footer.html")
  .then(res => res.text())
  .then(data => {
    document.getElementById("footer").innerHTML = data;
  });