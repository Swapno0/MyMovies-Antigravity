const celeb_award_set = new Set();
let selectedMovieId = "";
let selectedAwardId = "";
let selectedAwardName = "";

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

// Movie search filter
document.querySelector(".movieSearchBox input").addEventListener("input", function () {
    const input = this.value.toLowerCase();
    for (const movie of document.querySelectorAll(".movieInfo")) {
        const name = movie.querySelector(".movieName").innerText.toLowerCase();
        movie.style.display = name.includes(input) ? "" : "none";
    }
});

// Initial celeb awards
document.querySelectorAll(".awardInfoContainer .awardContainer").forEach((box) => {
    const movieID = box.querySelector(".awardInfo .id_name_date .movieID").innerText.trim();
    const awardID = box.querySelector(".awardInfo .id_name_date .awardID").innerText.trim();
    const awardName = box.querySelector(".awardInfo .id_name_date .awardName").innerText.trim();
    const recieveDate = box.querySelector(".awardInfo .id_name_date .recieveDate").innerText.trim();
    celeb_award_set.add({ movieID, awardID, awardName, recieveDate });
});

function renderCelebAwards() {
    const container = document.querySelector(".awardInfoContainer");
    container.replaceChildren();
    for (const item of celeb_award_set) {
        const outer = createEl("div", "awardContainer flex align");
        const info = createEl("div", "awardInfo flex align");
        const inner = createEl("div", "id_name_date");

        const movieIdEl = createEl("div", "movieID", item.movieID);
        movieIdEl.hidden = true;
        const awardIdEl = createEl("div", "awardID", item.awardID);
        awardIdEl.hidden = true;

        inner.append(
            movieIdEl,
            awardIdEl,
            createEl("div", "awardName", item.awardName),
            createEl("div", "recieveDate", item.recieveDate)
        );
        info.append(
            inner,
            createCrossBtn(() => {
                celeb_award_set.delete(item);
                renderCelebAwards();
            })
        );
        outer.appendChild(info);
        container.appendChild(outer);
    }
}
renderCelebAwards();

// Select movie
document.querySelectorAll(".awardInfoUpdateContainer .movieBox .movieShowBox .movieInfo").forEach((box) => {
    box.addEventListener("click", () => {
        const movieId = box.querySelector(".movieID").innerText.trim();
        const poster = box.querySelector("img").src;
        const movieName = box.querySelector(".movieName").innerText.trim();

        const selectedBox = document.querySelector(".awardInfoUpdateContainer .options .movieSelectedBox");
        selectedBox.replaceChildren();

        const info = createEl("div", "selectedMovieInfo flex align cursor");
        const idEl = createEl("div", "movieID", movieId);
        idEl.hidden = true;
        const img = document.createElement("img");
        img.src = poster;
        img.alt = movieName;
        img.width = 50;
        info.append(idEl, img, createEl("div", "movieName", movieName));
        selectedBox.appendChild(info);

        selectedMovieId = movieId;
    });
});

// Select award
document.querySelectorAll(".awardInfoUpdateContainer .awardUpdateContainer").forEach((box) => {
    box.addEventListener("click", () => {
        const awardId = box.querySelector(".awardUpdateInfo .awardID").innerText.trim();
        const awardname = box.querySelector(".awardUpdateInfo .awardName").innerText.trim();

        const selectedBox = document.querySelector(".options .awardSelectedBox");
        selectedBox.replaceChildren();

        const info = createEl("div", "selectedAwardInfo flex align justify");
        const inner = createEl("div", "id_name_date");
        const idEl = createEl("div", "awardID", awardId);
        idEl.hidden = true;
        inner.append(idEl, createEl("div", "awardName", awardname));
        info.appendChild(inner);
        selectedBox.appendChild(info);

        selectedAwardId = awardId;
        selectedAwardName = awardname;
    });
});

// Add award
document.querySelector(".awardInfoUpdateContainer .options .addAwardBtn").addEventListener("click", () => {
    const recieveDate = document.querySelector(".awardInfoUpdateContainer .options .recieveDateBox input").value.trim();
    if (selectedMovieId && selectedAwardId && selectedAwardName && recieveDate) {
        const exists = Array.from(celeb_award_set).some(
            (d) => d.awardID === selectedAwardId && d.recieveDate === recieveDate && d.movieID === selectedMovieId
        );
        if (!exists) {
            celeb_award_set.add({
                movieID: selectedMovieId,
                awardID: selectedAwardId,
                awardName: selectedAwardName,
                recieveDate,
            });
            renderCelebAwards();
        }
    }

    selectedAwardId = "";
    selectedMovieId = "";
    selectedAwardName = "";
    document.querySelector(".awardInfoUpdateContainer .options .awardSelectedBox").replaceChildren();
    document.querySelector(".awardInfoUpdateContainer .options .movieSelectedBox").replaceChildren();
    document.querySelector(".awardInfoUpdateContainer .options .recieveDateBox input").value = "";
});

// Submit update
document.querySelector(".updateDiv .updateBtn").addEventListener("click", async () => {
    const celebID = document.querySelector(".container1 .basicInfo .celebID").innerText.trim();
    const changed_name = document.querySelector(".container1 .basicInfoUpdateBox .celebName input").value;
    const changed_avatar = document.querySelector(".container1 .basicInfoUpdateBox .avatar input").files[0];
    const changed_bio = document.querySelector(".container1 .basicInfoUpdateBox .celebBio textarea").value;
    const changed_country = document.querySelector(".container1 .basicInfoUpdateBox .country input").value;
    const changed_gender = document.querySelector(".container1 .basicInfoUpdateBox .gender input").value;

    const celebData = { celebID, changed_name, changed_bio, changed_country, changed_gender };

    const allData = new FormData();
    allData.append("celebData", JSON.stringify(celebData));
    allData.append("avatar", changed_avatar);
    allData.append("celebAward", JSON.stringify(Array.from(celeb_award_set)));

    const response = await fetch("/admin/updateCeleb", {
        method: "POST",
        body: allData,
    });
    const data = await response.json();
    window.location.href = data.redirectURL;
});

// Delete celeb
document.querySelector(".container0 .deleteCelebButton").addEventListener("click", async () => {
    const celebID = document.querySelector(".container1 .basicInfo .celebID").innerText.trim();
    const response = await fetch("/admin/deleteCeleb", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ celebID }),
    });
    const data = await response.json();
    window.location.href = data.redirectURL;
});
