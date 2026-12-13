// enroll.js — runs in a normal tab (the popup would close when the device prompt opens)

const enrollPassword = document.getElementById("enrollPassword");
const enrollButton = document.getElementById("enrollButton");
const enrollMessage = document.getElementById("enrollMessage");

enrollButton.addEventListener("click", async function() {

    enrollMessage.textContent = "";
    enrollButton.disabled = true;

    try {
        if (!(await checkMasterPassword(enrollPassword.value))) {
            enrollMessage.textContent = "Incorrect master password.";
            return;
        }

        enrollMessage.textContent = "Scan your fingerprint…";
        await registerFingerprint();

        enrollPassword.value = "";
        enrollMessage.textContent = "Fingerprint enabled. You can close this tab.";

    } catch (error) {
        enrollMessage.textContent =
            error.name === "NotAllowedError"
                ? "Cancelled. Try again when you're ready."
                : "Could not set up fingerprint: " + error.message;
    } finally {
        enrollButton.disabled = false;
    }
});

enrollPassword.addEventListener("keydown", function(event) {
    if (event.key === "Enter") enrollButton.click();
});
