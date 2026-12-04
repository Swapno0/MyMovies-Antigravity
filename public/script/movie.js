// Back button
document.querySelector(".backBtn").addEventListener("click", () => {
    if (document.referrer) {
        window.location.href = document.referrer;
    } else {
        window.location.href = "/home";
    }
});

// Dynamic color extraction with ColorThief (safe against CORS/tainted canvas errors)
const img = document.querySelector(".imageContainer .poster");
const colorThief = new ColorThief();

function applyColor() {
    try {
        const color = colorThief.getColor(img);
        if (!Array.isArray(color) || color.length < 3) return;
        const [r, g, b] = color;
        document.querySelector(".imageCoverer").style.backgroundImage =
            `linear-gradient(to right, rgb(${r}, ${g}, ${b}), rgba(${r}, ${g}, ${b}, 0.999), rgba(${r}, ${g}, ${b}, 0.98), rgba(${r}, ${g}, ${b}, 0.8), rgba(${r}, ${g}, ${b}, 0.79), rgba(${r}, ${g}, ${b}, 0.78))`;

        document.querySelectorAll(".awardInfoBox, .castInfoBox").forEach((box) => {
            box.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
        });
    } catch {
        // Ignore ColorThief canvas security errors on external images
    }
}

if (img) {
    if (img.complete) {
        applyColor();
    } else {
        img.addEventListener("load", applyColor);
    }
}

// Duration formatting (handles durations under 60 minutes safely)
const durationEl = document.querySelector(".duration");
if (durationEl) {
    const totalMins = parseInt(durationEl.innerText, 10) || 0;
    const hour = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const li = document.createElement("li");
    li.textContent = `${hour}h ${mins}m`;
    durationEl.replaceChildren(li);
}

// Watchlist bookmark toggle
const box = document.querySelector(".bookmark");
if (box) {
    box.addEventListener("click", async () => {
        const movieID = document.querySelector(".basicInfoBox .movieID").innerText;
        if (box.style.fill === "rgb(229, 82, 82)") {
            box.style.fill = "rgba(0, 0, 0, 0.539)";
            await fetch("/movie/removeFromWatchList", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ movieID }),
            });
        } else {
            box.style.fill = "rgb(229, 82, 82)";
            await fetch("/movie/addToWatchList", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ movieID }),
            });
        }
    });

    box.addEventListener("mouseenter", () => {
        if (box.style.fill !== "rgb(229, 82, 82)") {
            box.style.fill = "rgba(164, 164, 164, 0.609)";
        }
    });

    box.addEventListener("mouseleave", () => {
        if (box.style.fill !== "rgb(229, 82, 82)") {
            box.style.fill = "rgba(0, 0, 0, 0.539)";
        }
    });
}

async function main() {
    const response = await fetch("/movie/getWatchList");
    if (!response.ok) return;
    const watchList = await response.json();
    const movieID = document.querySelector(".basicInfoBox .movieID")?.innerText;

    for (const row of watchList.rows || []) {
        if (String(row.MOVIEID) === String(movieID)) {
            document.querySelector(".bookmark").style.fill = "rgb(229, 82, 82)";
        }
    }
}
main();

document.querySelectorAll(".castInfoBox").forEach((cast) => {
    cast.addEventListener("click", () => {
        const castID = cast.querySelector(".castID").innerText;
        window.location.href = `/celeb?ID=${encodeURIComponent(castID)}`;
    });
});

document.querySelectorAll(".dirbox").forEach((director) => {
    director.addEventListener("click", () => {
        const directorID = director.querySelector(".directorID").innerText;
        window.location.href = `/celeb?ID=${encodeURIComponent(directorID)}`;
    });
});

document.querySelector(".addReviewBtn")?.addEventListener("click", () => {
    const movieID = document.querySelector(".basicInfoBox .movieID").innerText;
    window.location.href = `/movie/addReviewPage?ID=${encodeURIComponent(movieID)}`;
});
