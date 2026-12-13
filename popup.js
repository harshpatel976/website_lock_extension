// popup.js

const passwordInput = document.getElementById("masterPassword");
const setPasswordButton = document.getElementById("setPassword");

const websiteInput = document.getElementById("websiteInput");
const addWebsiteButton = document.getElementById("addWebsite");

const websiteList = document.getElementById("websiteList");
const message = document.getElementById("message");


// Set master password
setPasswordButton.addEventListener("click", async function() {

    const password = passwordInput.value;

    if (password.length < 8) {
        message.textContent = "Password must have at least 8 characters.";
        return;
    }

    const existing = await chrome.storage.local.get("passwordHash");

    if (existing.passwordHash) {
        message.textContent = "Password is already configured.";
        return;
    }

    const salt = crypto.getRandomValues(new Uint8Array(16));

    const passwordHash = await hashPassword(password, salt);

    await chrome.storage.local.set({
        passwordHash: passwordHash,
        passwordSalt: toBase64(salt)
    });

    passwordInput.value = "";

    message.textContent = "Master password saved successfully!";
    checkPasswordSetup();
});


// Normalize website input
function normalizeDomain(input) {

    let url;

    try {
        url = new URL(
            input.includes("://") ? input : "https://" + input
        );
    } catch {
        return null;
    }

    if (!["http:", "https:"].includes(url.protocol)) {
        return null;
    }

    return url.hostname.toLowerCase();
}


// Add website
addWebsiteButton.addEventListener("click", async function() {

    const domain = normalizeDomain(websiteInput.value.trim());

    if (!domain) {
        message.textContent = "Enter a valid website domain.";
        return;
    }

    const data = await chrome.storage.local.get("lockedDomains");

    const domains = data.lockedDomains || [];

    if (domains.includes(domain)) {
        message.textContent = "Website is already locked.";
        return;
    }

    domains.push(domain);

    await chrome.storage.local.set({
        lockedDomains: domains
    });

    websiteInput.value = "";

    message.textContent = "Website added successfully!";

    loadWebsites();
});


// Display locked websites
async function loadWebsites() {

    const data = await chrome.storage.local.get("lockedDomains");

    const domains = data.lockedDomains || [];

    websiteList.innerHTML = "";

    domains.forEach(function(domain) {

        const li = document.createElement("li");

        const span = document.createElement("span");
        span.textContent = domain;

        const removeButton = document.createElement("button");
        removeButton.textContent = "Remove";

        removeButton.addEventListener("click", async function() {

            const updated = domains.filter(
                item => item !== domain
            );

            await chrome.storage.local.set({
                lockedDomains: updated
            });

            loadWebsites();
        });

        li.appendChild(span);
        li.appendChild(removeButton);

        websiteList.appendChild(li);
    });
}


// Check password configuration
async function checkPasswordSetup() {

    const data = await chrome.storage.local.get("passwordHash");

    if (data.passwordHash) {
        document.getElementById("setupSection").style.display = "none";
        document.getElementById("fingerprintSection").hidden = false;
        refreshFingerprint();
    }
}


// Fingerprint status + buttons
const fpStatus = document.getElementById("fpStatus");
const fpSetup = document.getElementById("fpSetup");
const fpRemove = document.getElementById("fpRemove");

async function refreshFingerprint() {
    const enabled = await hasFingerprint();
    fpStatus.textContent = enabled ? "Fingerprint unlock is on." : "Unlock with your device fingerprint.";
    fpSetup.textContent = enabled ? "Set up again" : "Set up fingerprint";
    fpRemove.hidden = !enabled;
}

fpSetup.addEventListener("click", function() {
    // Opens a full tab: the popup would close when the fingerprint prompt appears
    chrome.tabs.create({ url: chrome.runtime.getURL("enroll.html") });
});

fpRemove.addEventListener("click", async function() {
    await removeFingerprint();
    refreshFingerprint();
});


// Initial loading
checkPasswordSetup();
loadWebsites();