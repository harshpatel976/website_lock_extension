// lock.js

const unlockForm = document.getElementById("unlockForm");
const passwordInput = document.getElementById("unlockPassword");
const errorMessage = document.getElementById("errorMessage");
const unlockButton = document.getElementById("unlockButton");
const hang = document.getElementById("hang");
const card = document.getElementById("card");
const siteName = document.getElementById("siteName");
const page = document.getElementById("page");
const hero = document.getElementById("hero");
const layers = document.querySelectorAll(".bg-layer");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Get tab ID from the URL
const params = new URLSearchParams(window.location.search);
const tabId = Number(params.get("tabId"));


// ---- Live background: cross-fade between the two scenes ----
let currentLayer = 0;

if (!reduceMotion) {
    window.setInterval(function() {
        layers[currentLayer].classList.remove("on");
        currentLayer = (currentLayer + 1) % layers.length;
        layers[currentLayer].classList.add("on");
    }, 8000);
}


// ---- Interactive: background parallax + the web leans toward the mouse ----
if (!reduceMotion) {
    window.addEventListener("mousemove", function(event) {
        const x = event.clientX / window.innerWidth - 0.5;   // -0.5 .. 0.5
        const y = event.clientY / window.innerHeight - 0.5;
        page.style.setProperty("--px", x.toFixed(3));
        page.style.setProperty("--py", y.toFixed(3));
        hang.style.setProperty("--tilt", (x * 5).toFixed(2) + "deg");
    });
}


// ---- Click Spider-Man and he swings around ----
hero.addEventListener("click", function() {
    hero.classList.remove("wiggle");
    void hero.offsetWidth;
    hero.classList.add("wiggle");
});


// Show which website is locked
(async function showSite() {
    try {
        const key = "pending_" + tabId;
        const data = await chrome.storage.session.get(key);
        if (data[key]) {
            siteName.textContent = new URL(data[key]).hostname + " is locked.";
        }
    } catch (error) {
        // keep the default text
    }
})();


// Wrong password: small shake of the hanging card
function shake() {
    card.classList.remove("shake");
    void card.offsetWidth;          // restart animation
    card.classList.add("shake");
}


// Correct password: cut the web, let the card fall
function cutWeb() {
    return new Promise(function(resolve) {
        if (reduceMotion) {
            resolve();
            return;
        }
        page.classList.add("cut-scene");
        hang.classList.add("cut");
        window.setTimeout(resolve, 1000);
    });
}


// Open the original website: allow it once, cut the web, navigate
async function openWebsite() {

    const pendingKey = "pending_" + tabId;
    const sessionData = await chrome.storage.session.get(pendingKey);
    const originalUrl = sessionData[pendingKey];

    if (!originalUrl) {
        throw new Error("Original website URL not found.");
    }

    // Allow this exact navigation once
    await chrome.storage.session.set({
        ["allow_" + tabId]: originalUrl
    });

    await chrome.storage.session.remove(pendingKey);

    await cutWeb();

    await chrome.tabs.update(tabId, {
        url: originalUrl
    });
}


// Password unlock
unlockForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    errorMessage.textContent = "";
    unlockButton.disabled = true;

    try {
        if (!(await checkMasterPassword(passwordInput.value))) {
            errorMessage.textContent = "Incorrect password.";
            passwordInput.value = "";
            unlockButton.disabled = false;
            passwordInput.focus();
            shake();
            return;
        }

        await openWebsite();

    } catch (error) {
        errorMessage.textContent = error.message;
        unlockButton.disabled = false;
    }
});


// ---- Fingerprint first, password after 5 failed attempts ----
const MAX_ATTEMPTS = 5;

const fingerprintView = document.getElementById("fingerprintView");
const fingerprintButton = document.getElementById("fingerprintButton");
const fpHint = document.getElementById("fpHint");
const fpAttempts = document.getElementById("fpAttempts");

const failKey = "fpfails_" + tabId;
let failedAttempts = 0;
let scanning = false;

function showPasswordStep(reason) {
    fingerprintView.hidden = true;
    unlockForm.hidden = false;
    if (reason) errorMessage.textContent = reason;
    passwordInput.focus();
}

function updateAttempts() {
    fpAttempts.textContent = failedAttempts > 0
        ? "Attempt " + (failedAttempts + 1) + " of " + MAX_ATTEMPTS
        : "";
}

async function scanFingerprint() {

    if (scanning) return;
    scanning = true;

    errorMessage.textContent = "";
    fpHint.textContent = "Waiting for your fingerprint…";
    fingerprintButton.classList.add("scanning");

    try {
        const ok = await verifyFingerprint();
        if (!ok) throw new Error("Fingerprint not recognised.");

        fingerprintButton.classList.remove("scanning");
        fpHint.textContent = "Verified";
        await chrome.storage.session.remove(failKey);
        await openWebsite();
        return;

    } catch (error) {
        fingerprintButton.classList.remove("scanning");

        // The device can't do fingerprint right now: go straight to the password
        if (["NotSupportedError", "SecurityError", "InvalidStateError"].includes(error.name) ||
            error.message === "Fingerprint is not set up.") {
            showPasswordStep("Fingerprint is unavailable. Enter your master password.");
            return;
        }

        failedAttempts++;
        await chrome.storage.session.set({ [failKey]: failedAttempts });
        shake();

        if (failedAttempts >= MAX_ATTEMPTS) {
            showPasswordStep("Too many failed attempts. Enter your master password.");
            return;
        }

        errorMessage.textContent = "Fingerprint not recognised.";
        fpHint.textContent = "Tap to try again";
        updateAttempts();

    } finally {
        scanning = false;
    }
}

fingerprintButton.addEventListener("click", scanFingerprint);

(async function start() {

    const enabled = await hasFingerprint();

    if (!enabled) {
        showPasswordStep();
        return;
    }

    const saved = await chrome.storage.session.get(failKey);
    failedAttempts = saved[failKey] || 0;

    if (failedAttempts >= MAX_ATTEMPTS) {
        showPasswordStep("Too many failed attempts. Enter your master password.");
        return;
    }

    fingerprintView.hidden = false;
    updateAttempts();

    // Ask for the fingerprint right away, after the web has dropped in
    window.setTimeout(scanFingerprint, reduceMotion ? 100 : 1200);
})();