fetch('data/headphone.json')
    .then(res => res.json())
    .then(product => {
        document.getElementById('product-title').textContent = product.name;

        document.getElementById('breadcrumbs').innerHTML =
            product.category.breadcrumbs
                .map((item, index, arr) => {
                    const isLast = index === arr.length - 1;
                    return isLast
                        ? `<span class="breadcrumb-current">${item}</span>`
                        : `<span class="breadcrumb-link">${item}</span>`;
                })
                .join('<span class="breadcrumb-separator"> › </span>');

const mainImage = document.getElementById('main-image');
mainImage.src = product.media.mainImage;
const miniImage = document.getElementById('mini-images');
let galleryHtml =''
product.media.gallery.forEach((imgUrl, index) => {
    const activeClass = index === 0 ? 'active' : '';
    galleryHtml +=`<img class="mini-image ${activeClass}" src="${imgUrl}" onclick="updatePhoto(this)">`;
});
miniImage.innerHTML = galleryHtml;
        document.getElementById('product-rating_value').innerHTML = `(${product.rating.value})`;
        createStars(product.rating.value);
        document.getElementById('product-rating_reviewsCount').innerText=`Based on ${product.rating.reviewsCount} reviews`;
        document.getElementById('product-priceCount').innerHTML = product.price.formatted;
        document.getElementById("product-price_shipping").innerHTML = product.price.shipping;
        const highlights = product.highlights;
        let htmlContent = '<ul>';
        for (const [key, value] of Object.entries(highlights)) {

            const label = key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());

            htmlContent += `<li><strong>${label}:</strong> ${value}</li>`;
        }
        htmlContent += '</ul>';
        document.getElementById('product-highlights').innerHTML = htmlContent;
        document.getElementById('product-description_text').innerHTML = product.description;

        const specsSection = product.sections.find(s => s.title === "Technical Specifications");

        if (specsSection) {

            document.getElementById('accordion-title').innerText = specsSection.title;


            let specsHtml = '';
            specsSection.content.forEach(item => {
                specsHtml += `
            <div class="spec-row">
                <span class="spec-label">${item.label}</span>
                <span class="spec-value">${item.value}</span>
            </div>
        `;
            });
            document.getElementById('accordion-content').innerHTML = specsHtml;
        }


        const accordionBtn = document.getElementById('accordion-toggle');
        const accordionContent = document.getElementById('accordion-content');

        accordionBtn.addEventListener('click', () => {
            accordionContent.classList.toggle('active');
            // Поворот иконки (опционально)
            accordionBtn.querySelector('.accordion-icon').classList.toggle('rotate');
        });
    });
const minusBtn = document.getElementById('minus-btn');
const plusBtn = document.getElementById('plus-btn');
const qtyValue = document.getElementById('qty-value');

let currentQty = 1;

plusBtn.addEventListener('click', () => {
    currentQty++;
    qtyValue.textContent = currentQty;
});

minusBtn.addEventListener('click', () => {
    if (currentQty > 1) {
        currentQty--;
        qtyValue.textContent = currentQty;
    }
});

function createStars(rating, maxStars = 5) {
    const ratingEl = document.getElementById('product-rating_stars');
    ratingEl.innerHTML = '';

    for (let i = 1; i <= maxStars; i++) {
        const star = document.createElement('span');

        if (i <= Math.floor(rating)) {
            star.textContent = '★';
            star.className = 'star full';
        } else if (i - rating <= 0.5 && i - rating > 0) {
            star.textContent = '★';
            star.className = 'star half';
        } else {
            star.textContent = '★';
            star.className = 'star empty';
        }

        ratingEl.appendChild(star);
    }
}
function updatePhoto(element) {

    if (element.classList.contains('active')) return;
    const mainImg = document.getElementById('main-image');
    mainImg.src = element.src;
    document.querySelectorAll('.mini-image').forEach(img => {
        img.classList.remove('active');
    });
    element.classList.add('active');
}

function changeSlide(direction) {
    const thumbnails = document.querySelectorAll('.mini-image');
    let currentIndex = 0;


    thumbnails.forEach((img, index) => {
        if (img.classList.contains('active')) {
            currentIndex = index;
        }
    });


    let newIndex = currentIndex + direction;

    if (newIndex >= thumbnails.length) newIndex = 0;
    if (newIndex < 0) newIndex = thumbnails.length - 1;

    updatePhoto(thumbnails[newIndex]);
}

