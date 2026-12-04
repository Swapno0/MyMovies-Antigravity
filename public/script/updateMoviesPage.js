const cast_set = new Set();
const director_set = new Set();
const movie_award_set = new Set();
const genre_set = new Set();

function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
}

function createCrossBtn(onClick) {
    const crossWrap = createEl("div", "cross_btn cursor");
    const img = document.createElement("img");
    img.src = "/images/icons/cross_icon.svg";
    img.alt = "Remove";
    crossWrap.appendChild(img);
    crossWrap.addEventListener("click", onClick);
    return crossWrap;
}

// --- GENRES ---
document.querySelectorAll(".genreContainer .genreBox").forEach((box) => {
    const genreID = box.querySelector(".genreID").innerText.trim();
    const genreName = box.querySelector(".genreName").innerText.trim();
    genre_set.add({ genreID, genreName });
});

function renderGenres() {
    const container = document.querySelector(".container5 .genreContainer");
    container.replaceChildren();
    for (const item of genre_set) {
        const box = createEl("div", "genreBox flex align");
        const info = createEl("div", "genreInfo flex align");
        const idEl = createEl("div", "genreID", item.genreID);
        idEl.hidden = true;
        const nameEl = createEl("div", "genreName", item.genreName);
        info.append(idEl, nameEl);

        box.append(
            info,
            createCrossBtn(() => {
                genre_set.delete(item);
                renderGenres();
            })
        );
        container.appendChild(box);
    }
}
renderGenres();

document.querySelectorAll(".genreUpdateContainer .genreBox").forEach((box) => {
    box.addEventListener("click", () => {
        const genreID = box.querySelector(".genreID").innerText.trim();
        const genreName = box.querySelector(".genreName").innerText.trim();
        const exists = Array.from(genre_set).some((item) => item.genreID === genreID);
        if (!exists) {
            genre_set.add({ genreID, genreName });
            renderGenres();
        }
    });
});

// --- CAST ---
document.querySelectorAll(".castInfo .castBox").forEach((box) => {
    const celebName = box.querySelector(".info .name").innerText.trim();
    const celebID = box.querySelector(".info .celebID").innerText.trim();
    const image = box.querySelector(".info img").src;
    const role = box.querySelector(".info .role").innerText.trim();
    cast_set.add({ celebID, celebName, image, role });
});

function renderCast() {
    const container = document.querySelector(".castInfo");
    container.replaceChildren();
    for (const cast of cast_set) {
        const box = createEl("div", "castBox flex align");
        const info = createEl("div", "info flex align");
        const idEl = createEl("div", "celebID", cast.celebID);
        idEl.hidden = true;

        const img = document.createElement("img");
        img.src = cast.image || "";
        img.alt = cast.celebName || "";
        img.width = 65;
        img.height = 83;

        const nameRole = createEl("div", "name_role");
        nameRole.append(
            createEl("div", "name", cast.celebName),
            createEl("div", "role", cast.role)
        );
        info.append(idEl, img, nameRole);

        box.append(
            info,
            createCrossBtn(() => {
                cast_set.delete(cast);
                renderCast();
            })
        );
        container.appendChild(box);
    }
}
renderCast();

const searchBox = document.querySelector(".container2 .updateCastInfo .searchBox .searchBox");
searchBox.addEventListener("input", function () {
    const input = this.value.toLowerCase();
    for (const celeb of document.querySelectorAll(".celebShowBox .castBox")) {
        const name = celeb.querySelector(".name").innerText.toLowerCase();
        celeb.style.display = name.includes(input) ? "" : "none";
    }
});

let selectedCastCandidate = null;
document.querySelectorAll(".celebShowBox .castBox").forEach((box) => {
    box.addEventListener("click", () => {
        const celebName = box.querySelector(".name").innerText.trim();
        const celebID = box.querySelector(".celebID").innerText.trim();
        const image = box.querySelector("img").src;
        selectedCastCandidate = { celebName, celebID, image };

        const selectedEl = document.querySelector(".selectPortion .celebSelected");
        selectedEl.replaceChildren();
        const info = createEl("div", "info flex align");
        const idEl = createEl("div", "celebID", celebID);
        idEl.hidden = true;
        const img = document.createElement("img");
        img.src = image;
        img.alt = celebName;
        img.width = 65;
        img.height = 83;
        const nameRole = createEl("div", "name_role");
        nameRole.appendChild(createEl("div", "name", celebName));
        info.append(idEl, img, nameRole);
        selectedEl.appendChild(info);
    });
});

document.querySelector(".updateCastInfo .addBtn").addEventListener("click", () => {
    const role = document.querySelector(".selectPortion .roleBox input").value.trim();
    if (selectedCastCandidate && role) {
        const exists = Array.from(cast_set).some(
            (d) => d.celebID === selectedCastCandidate.celebID && d.role === role
        );
        if (!exists) {
            cast_set.add({ ...selectedCastCandidate, role });
            renderCast();
        }
    }
    selectedCastCandidate = null;
    document.querySelector(".selectPortion .roleBox input").value = "";
    document.querySelector(".selectPortion .celebSelected").replaceChildren();
});

// --- DIRECTORS ---
document.querySelectorAll(".directorInfo .directorBox").forEach((box) => {
    const celebName = box.querySelector(".info .name").innerText.trim();
    const celebID = box.querySelector(".info .celebID").innerText.trim();
    const image = box.querySelector(".info img").src;
    director_set.add({ celebID, celebName, image });
});

function renderDirectors() {
    const container = document.querySelector(".directorInfo");
    container.replaceChildren();
    for (const director of director_set) {
        const box = createEl("div", "directorBox flex align");
        const info = createEl("div", "info flex align");
        const idEl = createEl("div", "celebID", director.celebID);
        idEl.hidden = true;

        const img = document.createElement("img");
        img.src = director.image || "";
        img.alt = director.celebName || "";
        img.width = 65;
        img.height = 83;

        const nameRole = createEl("div", "name_role");
        nameRole.appendChild(createEl("div", "name", director.celebName));
        info.append(idEl, img, nameRole);

        box.append(
            info,
            createCrossBtn(() => {
                director_set.delete(director);
                renderDirectors();
            })
        );
        container.appendChild(box);
    }
}
renderDirectors();

const searchBoxD = document.querySelector(".container3 .updateDirectorInfo .searchBox .searchBox");
searchBoxD.addEventListener("input", function () {
    const input = this.value.toLowerCase();
    for (const celeb of document.querySelectorAll(".updateDirectorInfo .celebShowBox .directorBox")) {
        const name = celeb.querySelector(".name").innerText.toLowerCase();
        celeb.style.display = name.includes(input) ? "" : "none";
    }
});

let selectedDirectorCandidate = null;
document.querySelectorAll(".updateDirectorInfo .celebShowBox .directorBox").forEach((box) => {
    box.addEventListener("click", () => {
        const celebName = box.querySelector(".name").innerText.trim();
        const celebID = box.querySelector(".celebID").innerText.trim();
        const image = box.querySelector("img").src;
        selectedDirectorCandidate = { celebName, celebID, image };

        const selectedEl = document.querySelector(".updateDirectorInfo .selectPortion .celebSelected");
        selectedEl.replaceChildren();
        const info = createEl("div", "info flex align");
        const idEl = createEl("div", "celebID", celebID);
        idEl.hidden = true;
        const img = document.createElement("img");
        img.src = image;
        img.alt = celebName;
        img.width = 65;
        img.height = 83;
        const nameRole = createEl("div", "name_role");
        nameRole.appendChild(createEl("div", "name", celebName));
        info.append(idEl, img, nameRole);
        selectedEl.appendChild(info);
    });
});

document.querySelector(".updateDirectorInfo .addBtn").addEventListener("click", () => {
    if (selectedDirectorCandidate) {
        const exists = Array.from(director_set).some(
            (d) => d.celebID === selectedDirectorCandidate.celebID
        );
        if (!exists) {
            director_set.add({ ...selectedDirectorCandidate });
            renderDirectors();
        }
    }
    selectedDirectorCandidate = null;
    document.querySelector(".updateDirectorInfo .selectPortion .celebSelected").replaceChildren();
});

// --- MOVIE AWARDS ---
document.querySelectorAll(".awardInfoContainer .awardContainer").forEach((box) => {
    const awardID = box.querySelector(".awardID").innerText.trim();
    const awardName = box.querySelector(".awardName").innerText.trim();
    const recieveDate = box.querySelector(".awardRecieveDate").innerText.trim();
    movie_award_set.add({ awardID, awardName, recieveDate });
});

function renderMovieAwards() {
    const container = document.querySelector(".awardInfoContainer");
    container.replaceChildren();
    for (const item of movie_award_set) {
        const outer = createEl("div", "awardContainer flex align");
        const info = createEl("div", "awardInfo flex align");
        const inner = createEl("div", "id_name_date");
        const idEl = createEl("div", "awardID", item.awardID);
        idEl.hidden = true;
        inner.append(
            idEl,
            createEl("div", "awardName", item.awardName),
            createEl("div", "awardRecieveDate", item.recieveDate)
        );
        info.append(
            inner,
            createCrossBtn(() => {
                movie_award_set.delete(item);
                renderMovieAwards();
            })
        );
        outer.appendChild(info);
        container.appendChild(outer);
    }
}
renderMovieAwards();

let selectedAwardCandidate = null;
document.querySelectorAll(".awardInfoUpdateContainer .awardUpdateContainer").forEach((box) => {
    const awardID = box.querySelector(".awardUpdateInfo .awardID").innerText.trim();
    const awardName = box.querySelector(".awardUpdateInfo .awardName").innerText.trim();
    box.addEventListener("click", () => {
        selectedAwardCandidate = { awardID, awardName };
        const selectedBox = document.querySelector(".awardInfoUpdateContainer .options .awardSelectedBox");
        selectedBox.replaceChildren();

        const info = createEl("div", "awardSelectedInfo flex align justify");
        const idEl = createEl("div", "awardID", awardID);
        idEl.hidden = true;
        info.append(idEl, createEl("div", "awardName", awardName));
        selectedBox.appendChild(info);
    });
});

document.querySelector(".awardInfoUpdateContainer .options .addAwardBtn").addEventListener("click", () => {
    const recieveDate = document.querySelector(".awardInfoUpdateContainer .options .recieveDateBox input").value.trim();
    if (selectedAwardCandidate && recieveDate) {
        const exists = Array.from(movie_award_set).some(
            (d) => d.awardID === selectedAwardCandidate.awardID && d.recieveDate === recieveDate
        );
        if (!exists) {
            movie_award_set.add({ ...selectedAwardCandidate, recieveDate });
            renderMovieAwards();
        }
    }
    selectedAwardCandidate = null;
    document.querySelector(".awardInfoUpdateContainer .options .awardSelectedBox").replaceChildren();
    document.querySelector(".awardInfoUpdateContainer .options .recieveDateBox input").value = "";
});

// --- SUBMIT UPDATE ---
document.querySelector(".updateBtn").addEventListener("click", async () => {
    const movieID = document.querySelector(".container1 .basicInfo .movieID").innerText.trim();
    const changed_movieTitle = document.querySelector(".basicInfoUpdateBox .moviesName input").value;
    const changed_releaseDate = document.querySelector(".basicInfoUpdateBox .releaseDate input").value;
    const changed_duration = document.querySelector(".basicInfoUpdateBox .duration input").value;
    const changed_language = document.querySelector(".basicInfoUpdateBox .language input").value;
    const changed_country = document.querySelector(".basicInfoUpdateBox .country input").value;
    const changed_description = document.querySelector(".basicInfoUpdateBox .description textarea").value;
    const changed_poster = document.querySelector(".basicInfoUpdateBox .poster input").files[0];
    const changed_coverPhoto = document.querySelector(".basicInfoUpdateBox .coverPhoto input").files[0];

    const movieData = {
        movieID,
        changed_movieTitle,
        changed_releaseDate,
        changed_duration,
        changed_language,
        changed_country,
        changed_description,
    };

    const allData = new FormData();
    allData.append("movieData", JSON.stringify(movieData));
    allData.append("poster", changed_poster);
    allData.append("coverPhoto", changed_coverPhoto);
    allData.append("cast", JSON.stringify(Array.from(cast_set)));
    allData.append("director", JSON.stringify(Array.from(director_set)));
    allData.append("genre", JSON.stringify(Array.from(genre_set)));
    allData.append("movieAward", JSON.stringify(Array.from(movie_award_set)));

    const response = await fetch("/admin/updateMovie", {
        method: "POST",
        body: allData,
    });
    const data = await response.json();
    window.location.href = data.redirectURL;
});

// --- DELETE MOVIE ---
document.querySelector(".container0 .deleteMovieButton").addEventListener("click", async () => {
    const movieID = document.querySelector(".container1 .basicInfo .movieID").innerText.trim();
    const response = await fetch("/admin/deleteMovie", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ movieID }),
    });
    const data = await response.json();
    window.location.href = data.redirectURL;
});
