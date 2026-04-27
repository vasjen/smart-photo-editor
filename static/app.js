let cvReady = false;
let originalImage = null;
let originalMat = null;

const uploadZone = document.getElementById("uploadZone");
const fileInput = document.getElementById("fileInput");
const canvasOriginal = document.getElementById("canvasOriginal");
const canvasResult = document.getElementById("canvasResult");
const canvasWrapper = document.getElementById("canvasWrapper");
const controlsPanel = document.getElementById("controlsPanel");
const emptyState = document.getElementById("emptyState");
const spinnerOverlay = document.getElementById("spinnerOverlay");
const toastEl = document.getElementById("toast");

const btnGrayscale = document.getElementById("btnGrayscale");
const btnInvert = document.getElementById("btnInvert");
const btnBlur = document.getElementById("btnBlur");
const btnFaces = document.getElementById("btnFaces");
const btnRemoveBg = document.getElementById("btnRemoveBg");
const btnEdges = document.getElementById("btnEdges");
const btnReset = document.getElementById("btnReset");
const btnDownload = document.getElementById("btnDownload");

function onOpenCvReady() {
    cvReady = true;
    enableButtons();
    showToast("OpenCV.js загружен ✓", "success");
}

window.onOpenCvReady = onOpenCvReady;

uploadZone.addEventListener("click", () => fileInput.click());

uploadZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    uploadZone.classList.add("dragover");
});

uploadZone.addEventListener("dragleave", () => {
    uploadZone.classList.remove("dragover");
});

uploadZone.addEventListener("drop", (e) => {
    e.preventDefault();
    uploadZone.classList.remove("dragover");
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith("image/")) {
        loadImage(file);
    }
});

fileInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) loadImage(file);
});

function loadImage(file) {
    originalImage = file;
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            canvasOriginal.width = img.width;
            canvasOriginal.height = img.height;
            const ctx = canvasOriginal.getContext("2d");
            ctx.drawImage(img, 0, 0);

            canvasResult.width = img.width;
            canvasResult.height = img.height;
            const ctxR = canvasResult.getContext("2d");
            ctxR.clearRect(0, 0, img.width, img.height);

            if (cvReady) {
                if (originalMat) originalMat.delete();
                originalMat = cv.imread(canvasOriginal);
            }

            uploadZone.classList.add("has-image");
            uploadZone.style.display = "none";
            canvasWrapper.style.display = "grid";
            controlsPanel.style.display = "flex";
            emptyState.style.display = "flex";

            enableButtons();
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function enableButtons() {
    const hasImage = !!originalImage;
    const ready = hasImage && cvReady;

    btnGrayscale.disabled = !ready;
    btnInvert.disabled = !ready;
    btnBlur.disabled = !ready;
    btnFaces.disabled = !hasImage;
    btnRemoveBg.disabled = !hasImage;
    btnEdges.disabled = !hasImage;
    btnReset.disabled = !hasImage;
}

btnGrayscale.addEventListener("click", () => {
    if (!cvReady || !originalMat) return;
    const src = originalMat.clone();
    const dst = new cv.Mat();
    cv.cvtColor(src, dst, cv.COLOR_RGBA2GRAY);
    cv.imshow(canvasResult, dst);
    src.delete();
    dst.delete();
    emptyState.style.display = "none";
    btnDownload.disabled = false;
    showToast("Оттенки серого применены", "success");
});

btnInvert.addEventListener("click", () => {
    if (!cvReady || !originalMat) return;
    const src = originalMat.clone();
    const channels = new cv.MatVector();
    cv.split(src, channels);
    const invR = new cv.Mat();
    const invG = new cv.Mat();
    const invB = new cv.Mat();
    cv.bitwise_not(channels.get(0), invR);
    cv.bitwise_not(channels.get(1), invG);
    cv.bitwise_not(channels.get(2), invB);
    const merged = new cv.MatVector();
    merged.push_back(invR);
    merged.push_back(invG);
    merged.push_back(invB);
    merged.push_back(channels.get(3));
    const dst = new cv.Mat();
    cv.merge(merged, dst);
    cv.imshow(canvasResult, dst);
    src.delete();
    dst.delete();
    invR.delete();
    invG.delete();
    invB.delete();
    channels.delete();
    merged.delete();
    emptyState.style.display = "none";
    btnDownload.disabled = false;
    showToast("Инверсия применена", "success");
});

btnBlur.addEventListener("click", () => {
    if (!cvReady || !originalMat) return;
    const src = originalMat.clone();
    const dst = new cv.Mat();
    const ksize = new cv.Size(15, 15);
    cv.GaussianBlur(src, dst, ksize, 0);
    cv.imshow(canvasResult, dst);
    src.delete();
    dst.delete();
    emptyState.style.display = "none";
    btnDownload.disabled = false;
    showToast("Размытие применено", "success");
});

btnFaces.addEventListener("click", () => sendToServer("detect_faces"));
btnRemoveBg.addEventListener("click", () => sendToServer("remove_bg"));
btnEdges.addEventListener("click", () => sendToServer("find_edges"));

async function sendToServer(operation) {
    if (!originalImage) return;

    spinnerOverlay.classList.add("active");
    const formData = new FormData();
    formData.append("image", originalImage);
    formData.append("operation", operation);

    try {
        const response = await fetch("/api/process", {
            method: "POST",
            body: formData,
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.error || `Ошибка сервера: ${response.status}`);
        }

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
            canvasResult.width = img.width;
            canvasResult.height = img.height;
            const ctx = canvasResult.getContext("2d");
            ctx.clearRect(0, 0, img.width, img.height);
            ctx.drawImage(img, 0, 0);
            URL.revokeObjectURL(url);
            emptyState.style.display = "none";
            btnDownload.disabled = false;

            const opLabels = {
                detect_faces: "Лица найдены",
                remove_bg: "Фон удалён",
                find_edges: "Контуры найдены",
            };
            showToast(opLabels[operation] || "Готово", "success");
        };
        img.src = url;
    } catch (err) {
        showToast(err.message, "error");
    } finally {
        spinnerOverlay.classList.remove("active");
    }
}

btnReset.addEventListener("click", () => {
    if (!originalMat) return;
    const ctx = canvasResult.getContext("2d");
    ctx.clearRect(0, 0, canvasResult.width, canvasResult.height);
    emptyState.style.display = "flex";
    btnDownload.disabled = true;
    showToast("Сброшено к оригиналу", "success");
});

btnDownload.addEventListener("click", () => {
    const link = document.createElement("a");
    link.download = "smart-photo-result.png";
    link.href = canvasResult.toDataURL("image/png");
    link.click();
    showToast("Файл скачивается…", "success");
});

function showToast(message, type) {
    toastEl.textContent = message;
    toastEl.className = "toast " + type;
    requestAnimationFrame(() => {
        toastEl.classList.add("show");
    });
    setTimeout(() => {
        toastEl.classList.remove("show");
    }, 3000);
}
