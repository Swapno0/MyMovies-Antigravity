let currentScan = { movies: [], celebs: [], isBrowserUpload: false };

const moviesDirInput = document.getElementById("moviesDirInput");
const celebsDirInput = document.getElementById("celebsDirInput");
const includeDuplicatesInput = document.getElementById("includeDuplicatesInput");
const scanStatus = document.getElementById("scanStatus");
const previewSection = document.getElementById("previewSection");
const skippedSummary = document.getElementById("skippedSummary");
const moviesPreviewWrap = document.getElementById("moviesPreviewWrap");
const celebsPreviewWrap = document.getElementById("celebsPreviewWrap");
const moviesPreviewBody = document.getElementById("moviesPreviewBody");
const celebsPreviewBody = document.getElementById("celebsPreviewBody");
const moviesCount = document.getElementById("moviesCount");
const celebsCount = document.getElementById("celebsCount");
const resultSection = document.getElementById("resultSection");
const resultSummary = document.getElementById("resultSummary");
const commitBtn = document.getElementById("commitBtn");

function setStatus(message) {
    scanStatus.hidden = false;
    scanStatus.textContent = message;
}

document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
        document.querySelectorAll("[data-preset]").forEach((b) => b.classList.remove("activePreset"));
        btn.classList.add("activePreset");
        if (btn.dataset.preset === "public") {
            moviesDirInput.value = "public/images/movie_images";
            celebsDirInput.value = "public/images/celebs";
        } else {
            moviesDirInput.value = "ingest/movies";
            celebsDirInput.value = "ingest/celebs";
        }
    });
});

function createCellInput(type, value, onChange) {
    const td = document.createElement("td");
    const input = document.createElement(type === "textarea" ? "textarea" : "input");
    if (type !== "textarea") input.type = type;
    input.value = value ?? "";
    input.addEventListener("input", () => onChange(input.value));
    td.appendChild(input);
    return td;
}

function createSelectCell(options, value, onChange) {
    const td = document.createElement("td");
    const select = document.createElement("select");
    for (const optVal of options) {
        const opt = document.createElement("option");
        opt.value = optVal;
        opt.textContent = optVal;
        if (optVal === value) opt.selected = true;
        select.appendChild(opt);
    }
    select.addEventListener("change", () => onChange(select.value));
    td.appendChild(select);
    return td;
}

function createSourceCell(source, needsReview, extraNote) {
    const td = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = source || "Default";
    td.appendChild(badge);

    if (needsReview) {
        const br = document.createElement("br");
        const rev = document.createElement("span");
        rev.className = "badge review";
        rev.textContent = "Needs Review";
        td.append(br, rev);
    }
    if (extraNote) {
        const note = document.createElement("div");
        note.className = "hint";
        note.textContent = extraNote;
        td.appendChild(note);
    }
    return td;
}

function renderPreview(data) {
    currentScan = {
        movies: (data.movies || []).map((m) => ({ ...m, _selected: true })),
        celebs: (data.celebs || []).map((c) => ({ ...c, _selected: true })),
        isBrowserUpload: Boolean(data.isBrowserUpload),
    };

    previewSection.hidden = false;
    resultSection.hidden = true;

    const skippedMovies = data.skippedDuplicates?.movies?.length || 0;
    const skippedCelebs = data.skippedDuplicates?.celebs?.length || 0;
    skippedSummary.textContent = `Skipped duplicates: ${skippedMovies} movie(s), ${skippedCelebs} celebrity(ies).`;

    moviesPreviewBody.replaceChildren();
    celebsPreviewBody.replaceChildren();

    moviesCount.textContent = String(currentScan.movies.length);
    celebsCount.textContent = String(currentScan.celebs.length);

    moviesPreviewWrap.hidden = currentScan.movies.length === 0;
    celebsPreviewWrap.hidden = currentScan.celebs.length === 0;

    for (const movie of currentScan.movies) {
        const tr = document.createElement("tr");

        const checkTd = document.createElement("td");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = true;
        cb.addEventListener("change", () => {
            movie._selected = cb.checked;
        });
        checkTd.appendChild(cb);

        tr.append(
            checkTd,
            createCellInput("text", movie.title, (v) => (movie.title = v)),
            createCellInput("date", movie.releaseDate, (v) => (movie.releaseDate = v)),
            createCellInput("number", movie.duration, (v) => (movie.duration = Number(v))),
            createCellInput("text", movie.language, (v) => (movie.language = v)),
            createCellInput("text", movie.country, (v) => (movie.country = v)),
            createCellInput(
                "text",
                Array.isArray(movie.genres) ? movie.genres.join(", ") : movie.genres,
                (v) => (movie.genres = v.split(",").map((g) => g.trim()).filter(Boolean))
            ),
            createCellInput("textarea", movie.description, (v) => (movie.description = v)),
            createSourceCell(
                movie.source,
                movie.needsReview,
                movie.coverFallback ? "Cover = Poster" : ""
            )
        );
        moviesPreviewBody.appendChild(tr);
    }

    for (const celeb of currentScan.celebs) {
        const tr = document.createElement("tr");

        const checkTd = document.createElement("td");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = true;
        cb.addEventListener("change", () => {
            celeb._selected = cb.checked;
        });
        checkTd.appendChild(cb);

        tr.append(
            checkTd,
            createCellInput("text", celeb.name, (v) => (celeb.name = v)),
            createSelectCell(["Male", "Female", "Other"], celeb.gender || "Other", (v) => (celeb.gender = v)),
            createCellInput("text", celeb.country, (v) => (celeb.country = v)),
            createCellInput("textarea", celeb.bio, (v) => (celeb.bio = v)),
            createSourceCell(celeb.source, celeb.needsReview, "")
        );
        celebsPreviewBody.appendChild(tr);
    }
}

document.getElementById("scanServerBtn").addEventListener("click", async () => {
    setStatus("Scanning server folders and looking up metadata...");
    const response = await fetch("/admin/autoImport/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            mode: "server",
            moviesDir: moviesDirInput.value.trim(),
            celebsDir: celebsDirInput.value.trim(),
            includeDuplicates: includeDuplicatesInput.checked,
        }),
    });
    const data = await response.json();
    if (!response.ok) {
        setStatus(data.error || "Scan failed.");
        return;
    }
    setStatus(`Scan complete: ${data.movies.length} movie(s), ${data.celebs.length} celebrity(ies) ready for review.`);
    renderPreview(data);
});

document.getElementById("scanUploadBtn").addEventListener("click", async () => {
    const movieFiles = document.getElementById("movieFolderInput").files;
    const celebFiles = document.getElementById("celebFolderInput").files;

    if (!movieFiles.length && !celebFiles.length) {
        setStatus("Select at least one movies or celebrities folder first.");
        return;
    }

    setStatus("Uploading selected files and looking up metadata...");
    const formData = new FormData();
    formData.append("mode", "upload");
    formData.append("includeDuplicates", String(includeDuplicatesInput.checked));
    for (const file of movieFiles) formData.append("movieFiles", file);
    for (const file of celebFiles) formData.append("celebFiles", file);

    const response = await fetch("/admin/autoImport/scan", {
        method: "POST",
        body: formData,
    });
    const data = await response.json();
    if (!response.ok) {
        setStatus(data.error || "Upload scan failed.");
        return;
    }
    setStatus(`Scan complete: ${data.movies.length} movie(s), ${data.celebs.length} celebrity(ies) ready for review.`);
    renderPreview(data);
});

commitBtn.addEventListener("click", async () => {
    const selectedMovies = currentScan.movies.filter((m) => m._selected);
    const selectedCelebs = currentScan.celebs.filter((c) => c._selected);

    if (selectedMovies.length === 0 && selectedCelebs.length === 0) {
        setStatus("Select at least one item to import.");
        return;
    }

    commitBtn.disabled = true;
    setStatus("Uploading images to Cloudinary and committing to PostgreSQL...");

    try {
        const response = await fetch("/admin/autoImport/commit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                movies: selectedMovies,
                celebs: selectedCelebs,
                isBrowserUpload: currentScan.isBrowserUpload,
            }),
        });
        const result = await response.json();
        resultSection.hidden = false;
        resultSummary.replaceChildren();

        const summaryLine = document.createElement("p");
        summaryLine.className = "resultItem";
        summaryLine.textContent = `Imported ${result.importedMovies?.length || 0} movie(s) and ${result.importedCelebs?.length || 0} celebrity(ies).`;
        resultSummary.appendChild(summaryLine);

        for (const err of result.errors || []) {
            const errEl = document.createElement("p");
            errEl.className = "resultItem resultError";
            errEl.textContent = `Error (${err.type} "${err.name || err.title}"): ${err.error}`;
            resultSummary.appendChild(errEl);
        }

        setStatus("Import complete.");
    } finally {
        commitBtn.disabled = false;
    }
});
