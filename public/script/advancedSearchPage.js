const genre_set = new Set();
const language_set = new Set();

// Genre multi-select toggle
document.querySelectorAll(".genreName").forEach((element) => {
    element.addEventListener("click", () => {
        element.classList.toggle("genreClicked");
        const id = element.querySelector(".genreID").innerText.trim();
        if (genre_set.has(id)) {
            genre_set.delete(id);
        } else {
            genre_set.add(id);
        }
    });
});

// Language single-select toggle (allows deselecting active pill)
const languageArr = document.querySelectorAll(".languageName");
languageArr.forEach((element) => {
    element.addEventListener("click", () => {
        const wasSelected = element.classList.contains("languageClicked");
        languageArr.forEach((elm) => elm.classList.remove("languageClicked"));
        language_set.clear();

        if (!wasSelected) {
            element.classList.add("languageClicked");
            language_set.add(element.querySelector(".languageID").innerText.trim());
        }
    });
});

// Filter button
document.querySelector(".filterBtn").addEventListener("click", async () => {
    const duration = document.querySelector(".durationFilter input").value;
    const rating = document.querySelector(".ratingFilter input").value;
    const startDate = document.querySelector(".releaseDateFilter1 input").value;
    const endDate = document.querySelector(".releaseDateFilter2 input").value;
    const dataFilters = { duration, rating, startDate, endDate };

    const allData = new FormData();
    allData.append("genre", JSON.stringify(Array.from(genre_set)));
    allData.append("language", JSON.stringify(Array.from(language_set)));
    allData.append("data", JSON.stringify(dataFilters));

    const response = await fetch("/advancedSearch/filter", {
        method: "POST",
        body: allData,
    });
    const data = await response.json();

    const container = document.querySelector(".allMovieContainer");
    container.replaceChildren();

    const rows = data?.movieInfo?.rows || [];
    const fragment = document.createDocumentFragment();

    for (const movie of rows) {
        const card = document.createElement("div");
        card.className = "movieContainer flex align cursor";

        const idEl = document.createElement("div");
        idEl.className = "movieId";
        idEl.hidden = true;
        idEl.textContent = String(movie.ID);

        const img = document.createElement("img");
        img.src = movie.POSTER || "";
        img.alt = movie.TITLE || "";
        img.height = 85;

        const nameEl = document.createElement("div");
        nameEl.className = "movieName";
        nameEl.textContent = movie.TITLE || "";

        card.append(idEl, img, nameEl);
        card.addEventListener("click", () => {
            window.location.href = `/movie?ID=${encodeURIComponent(movie.ID)}`;
        });

        fragment.appendChild(card);
    }

    container.appendChild(fragment);
});
