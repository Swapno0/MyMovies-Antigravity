// Hamburger menu open/close
document.querySelector(".hamburger_btn").addEventListener("click", () => {
    document.body.classList.add("blur");
    document.querySelector(".hamburgerBox").classList.add("hamburger_pop", "unblur");
    document.querySelector(".hamburgerBox").classList.remove("hamburger_close");
});

document.querySelector(".cross_btn").addEventListener("click", () => {
    document.body.classList.remove("blur");
    document.querySelector(".hamburgerBox").classList.add("hamburger_close");
    document.querySelector(".hamburgerBox").classList.remove("hamburger_pop");
});

// Global header search bar
let allMovies = null;
let allCelebs = null;

async function bringInfo() {
    try {
        const response = await fetch("/searchShow");
        if (!response.ok) return;
        const data = await response.json();
        allMovies = data.allMovies;
        allCelebs = data.allCelebs;
    } catch {
        // Ignore transient fetch errors on header search preload
    }
}
bringInfo();

function createSearchCard({ boxClass, idClass, id, imgSrc, imgWidth, nameClass, name, href }) {
    const box = document.createElement("div");
    box.className = `${boxClass} flex align cursor`;

    const idEl = document.createElement("div");
    idEl.className = idClass;
    idEl.hidden = true;
    idEl.textContent = String(id);

    const img = document.createElement("img");
    img.src = imgSrc || "";
    img.alt = name || "";
    img.height = 85;
    if (imgWidth) img.width = imgWidth;

    const nameEl = document.createElement("div");
    nameEl.className = nameClass;
    nameEl.textContent = name || "";

    box.append(idEl, img, nameEl);
    box.addEventListener("click", () => {
        window.location.href = href;
    });

    return box;
}

document.querySelector(".search_bar input").addEventListener("input", function () {
    const infoBoxes = document.querySelector(".infoBoxes");
    infoBoxes.replaceChildren();

    const input = this.value.trim().toLowerCase();
    if (!input || !allMovies?.rows || !allCelebs?.rows) {
        return;
    }

    const fragment = document.createDocumentFragment();

    for (const movie of allMovies.rows) {
        if ((movie.TITLE || "").toLowerCase().includes(input)) {
            fragment.appendChild(
                createSearchCard({
                    boxClass: "searchedMovieBox",
                    idClass: "s_movieID",
                    id: movie.ID,
                    imgSrc: movie.POSTER,
                    nameClass: "s_movieName",
                    name: movie.TITLE,
                    href: `/movie?ID=${encodeURIComponent(movie.ID)}`,
                })
            );
        }
    }

    for (const celeb of allCelebs.rows) {
        if ((celeb.NAME || "").toLowerCase().includes(input)) {
            fragment.appendChild(
                createSearchCard({
                    boxClass: "searchedCelebBox",
                    idClass: "s_celebID",
                    id: celeb.ID,
                    imgSrc: celeb.AVATAR,
                    imgWidth: 70,
                    nameClass: "s_celebName",
                    name: celeb.NAME,
                    href: `/celeb?ID=${encodeURIComponent(celeb.ID)}`,
                })
            );
        }
    }

    infoBoxes.appendChild(fragment);
});
