const genre_set = new Set();
const cast_set = new Set();
const director_set = new Set();

// Genre toggle
document.querySelectorAll(".genreName").forEach((element) => {
    element.addEventListener("click", () => {
        element.classList.toggle("genreClicked");
        const genreId = element.querySelector(".genreID").innerText.trim();
        if (genre_set.has(genreId)) {
            genre_set.delete(genreId);
        } else {
            genre_set.add(genreId);
        }
    });
});

function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
}

function buildCelebSuggestionItem(celeb) {
    const li = createEl("li", "flex align cursor");

    const img = document.createElement("img");
    img.className = "celebAvatar";
    img.src = celeb.AVATAR || "";
    img.alt = celeb.NAME || "";
    img.width = 50;
    img.height = 50;

    const nameEl = createEl("div", "celebName", celeb.NAME || "");
    const idEl = createEl("div", "celebId", String(celeb.ID));
    idEl.hidden = true;

    li.append(img, nameEl, idEl);
    return li;
}

function buildAddedCastRow(item, includeRole, onRemove) {
    const row = createEl("div", "flex align cursor");

    const idEl = createEl("div", "celebID", String(item.celebID));
    idEl.hidden = true;

    const img = document.createElement("img");
    img.src = item.celebAvatar || "";
    img.alt = item.celebName || "";
    img.height = 50;
    img.width = 50;

    const nameEl = createEl("div", "celebName", item.celebName || "");

    const cross = document.createElement("img");
    cross.className = "cross_btn";
    cross.src = "/images/icons/cross_icon.svg";
    cross.alt = "Remove";
    cross.height = 30;
    cross.width = 30;
    cross.addEventListener("click", () => onRemove(item));

    if (includeRole) {
        const roleEl = createEl("div", "roleName", item.role || "");
        row.append(idEl, img, nameEl, roleEl, cross);
    } else {
        row.append(idEl, img, nameEl, cross);
    }

    return row;
}

function renderCastList() {
    const container = document.querySelector(".castContainer .celebAddedBox");
    container.replaceChildren();
    for (const item of cast_set) {
        container.appendChild(
            buildAddedCastRow(item, true, (target) => {
                cast_set.delete(target);
                renderCastList();
            })
        );
    }
}

function renderDirectorList() {
    const container = document.querySelector(".directorContainer .celebAddedBox");
    container.replaceChildren();
    for (const item of director_set) {
        container.appendChild(
            buildAddedCastRow(item, false, (target) => {
                director_set.delete(target);
                renderDirectorList();
            })
        );
    }
}

async function fetchCelebSuggestions(input) {
    const response = await fetch("/admin/getCastInfo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input }),
    });
    return response.json();
}

// Cast search
const castSearchInput = document.getElementsByName("celebSearchBox")[0];
castSearchInput.addEventListener("input", async () => {
    const input = castSearchInput.value.trim();
    const listEl = document.querySelector(".castContainer .celebShowBox ul");
    listEl.replaceChildren();
    if (!input) return;

    const castInfo = await fetchCelebSuggestions(input);
    const fragment = document.createDocumentFragment();
    for (const celeb of castInfo.rows || []) {
        fragment.appendChild(buildCelebSuggestionItem(celeb));
    }
    listEl.appendChild(fragment);
});

// Cast selection & add
document.querySelector(".castContainer .celebShowBox ul").addEventListener("click", (e) => {
    const li = e.target.closest("li");
    if (!li) return;

    const celebID = li.querySelector(".celebId").textContent;
    const celebName = li.querySelector(".celebName").textContent;
    const celebAvatar = li.querySelector("img").src;

    const selectedBox = document.querySelector(".castContainer .celebSelectedBox");
    selectedBox.replaceChildren();

    const preview = createEl("div", "flex align cursor");
    const img = document.createElement("img");
    img.className = "celebAvatar";
    img.src = celebAvatar;
    img.alt = celebName;
    img.width = 50;
    img.height = 50;
    const nameEl = createEl("div", "celebName", celebName);
    const idEl = createEl("div", "celebId", celebID);
    idEl.hidden = true;
    preview.append(img, nameEl, idEl);

    const addBtn = createEl("div", "add flex align cursor", "Add");
    addBtn.addEventListener("click", () => {
        const role = document.querySelector(".castContainer .role").value.trim();
        const exists = Array.from(cast_set).some(
            (d) => d.celebID === celebID && d.role === role
        );
        if (!exists && role) {
            cast_set.add({ celebID, role, celebName, celebAvatar });
        }
        selectedBox.replaceChildren();
        castSearchInput.value = "";
        document.getElementsByName("roleName")[0].value = "";
        renderCastList();
    });

    selectedBox.append(preview, addBtn);
    document.querySelector(".castContainer .celebShowBox ul").replaceChildren();
});

// Director search
const directorSearchInput = document.getElementsByName("celebSearchBox")[1];
directorSearchInput.addEventListener("input", async () => {
    const input = directorSearchInput.value.trim();
    const listEl = document.querySelector(".directorContainer .celebShowBox ul");
    listEl.replaceChildren();
    if (!input) return;

    const castInfo = await fetchCelebSuggestions(input);
    const fragment = document.createDocumentFragment();
    for (const celeb of castInfo.rows || []) {
        fragment.appendChild(buildCelebSuggestionItem(celeb));
    }
    listEl.appendChild(fragment);
});

// Director selection & add
document.querySelector(".directorContainer .celebShowBox ul").addEventListener("click", (e) => {
    const li = e.target.closest("li");
    if (!li) return;

    const celebID = li.querySelector(".celebId").textContent;
    const celebName = li.querySelector(".celebName").textContent;
    const celebAvatar = li.querySelector("img").src;

    const selectedBox = document.querySelector(".directorContainer .celebSelectedBox");
    selectedBox.replaceChildren();

    const preview = createEl("div", "flex align cursor");
    const img = document.createElement("img");
    img.className = "celebAvatar";
    img.src = celebAvatar;
    img.alt = celebName;
    img.width = 50;
    img.height = 50;
    const nameEl = createEl("div", "celebName", celebName);
    const idEl = createEl("div", "celebId", celebID);
    idEl.hidden = true;
    preview.append(img, nameEl, idEl);

    const addBtn = createEl("div", "add flex align cursor", "Add");
    addBtn.addEventListener("click", () => {
        const exists = Array.from(director_set).some((d) => d.celebID === celebID);
        if (!exists) {
            director_set.add({ celebID, celebName, celebAvatar });
        }
        selectedBox.replaceChildren();
        directorSearchInput.value = "";
        renderDirectorList();
    });

    selectedBox.append(preview, addBtn);
    document.querySelector(".directorContainer .celebShowBox ul").replaceChildren();
});

// Submit new movie
document.querySelector(".nextPageBtn").addEventListener("click", async () => {
    const moviesName = document.getElementsByName("moviesName")[0].value;
    const releaseDate = document.getElementsByName("releaseDate")[0].value;
    const duration = document.getElementsByName("duration")[0].value;
    const language = document.getElementsByName("language")[0].value;
    const country = document.getElementsByName("country")[0].value;
    const description = document.getElementsByName("description")[0].value;
    const poster = document.getElementsByName("poster")[0].files[0];
    const coverPhoto = document.getElementsByName("coverPhoto")[0].files[0];
    const movieData = { moviesName, releaseDate, duration, language, country, description };

    const allData = new FormData();
    allData.append("poster", poster);
    allData.append("coverPhoto", coverPhoto);
    allData.append("movieData", JSON.stringify(movieData));
    allData.append("cast", JSON.stringify(Array.from(cast_set)));
    allData.append("genre", JSON.stringify(Array.from(genre_set)));
    allData.append("director", JSON.stringify(Array.from(director_set)));

    const response = await fetch("/admin/addMovies", {
        method: "POST",
        body: allData,
    });
    const data = await response.json();
    window.location.href = data.redirectURL;
});
