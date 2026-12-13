
// background.js

// Check whether a website belongs to our locked website list
function isLockedWebsite(url, lockedDomains) {
    try {
        const hostname = new URL(url).hostname.toLowerCase();

        return lockedDomains.some(domain => {
            return hostname === domain ||
                   hostname.endsWith("." + domain);
        });

    } catch (error) {
        return false;
    }
}


// Detect website navigation
chrome.webNavigation.onBeforeNavigate.addListener(
    async function(details) {

        // Only handle main page navigation
        if (details.frameId !== 0) {
            return;
        }

        // Ignore Chrome internal pages and extension pages
        if (!details.url.startsWith("http://") &&
            !details.url.startsWith("https://")) {
            return;
        }

        const tabId = details.tabId;

        // Get saved settings
        const data = await chrome.storage.local.get([
            "lockedDomains",
            "passwordHash"
        ]);

        const lockedDomains = data.lockedDomains || [];

        // No password setup means no locking
        if (!data.passwordHash) {
            return;
        }

        // Check if this website is locked
        if (!isLockedWebsite(details.url, lockedDomains)) {
            return;
        }

        // Check whether this exact navigation was authorized
        const allowKey = "allow_" + tabId;
        const sessionData = await chrome.storage.session.get(allowKey);

        if (sessionData[allowKey] === details.url) {

            // Consume permission immediately
            await chrome.storage.session.remove(allowKey);
            return;
        }

        // Save the original URL for the password page
        const pendingKey = "pending_" + tabId;

        await chrome.storage.session.set({
            [pendingKey]: details.url
        });

        // Redirect to our password page
        const lockPage = chrome.runtime.getURL(
            "lock.html?tabId=" + tabId
        );

        await chrome.tabs.update(tabId, {
            url: lockPage
        });
    }
);


// Clean up temporary data when a tab closes
chrome.tabs.onRemoved.addListener(async function(tabId) {

    await chrome.storage.session.remove([
        "pending_" + tabId,
        "allow_" + tabId
    ]);

});
