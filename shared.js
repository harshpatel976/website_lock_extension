// shared.js — helpers used by the lock page and the fingerprint setup page

function toBase64(bytes) {
    return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

function fromBase64(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

function toBase64Url(bytes) {
    return toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value) {
    const b64 = value.replace(/-/g, "+").replace(/_/g, "/");
    return fromBase64(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
}

// PBKDF2 password hash (same parameters as the popup)
async function hashPassword(password, salt) {
    const key = await crypto.subtle.importKey(
        "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]
    );
    const hash = await crypto.subtle.deriveBits(
        { name: "PBKDF2", salt: salt, iterations: 310000, hash: "SHA-256" },
        key, 256
    );
    return toBase64(hash);
}

// Check the master password against the stored hash
async function checkMasterPassword(password) {
    const data = await chrome.storage.local.get(["passwordHash", "passwordSalt"]);
    if (!data.passwordHash || !data.passwordSalt) return false;
    const entered = await hashPassword(password, fromBase64(data.passwordSalt));
    return entered === data.passwordHash;
}


/* ---------- Fingerprint (WebAuthn platform authenticator) ----------
   Uses the device's own sign-in: Windows Hello, Touch ID, Android biometrics.
   We never see the fingerprint; the device only proves "the owner is here". */

// Create a fingerprint credential and store its public key
async function registerFingerprint() {
    const credential = await navigator.credentials.create({
        publicKey: {
            challenge: crypto.getRandomValues(new Uint8Array(32)),
            rp: { name: "Website Lock" },
            user: {
                id: crypto.getRandomValues(new Uint8Array(16)),
                name: "website-lock-owner",
                displayName: "Website Lock owner"
            },
            pubKeyCredParams: [
                { type: "public-key", alg: -7 },     // ES256
                { type: "public-key", alg: -257 }    // RS256 (Windows Hello)
            ],
            authenticatorSelection: {
                authenticatorAttachment: "platform",
                userVerification: "required",
                residentKey: "discouraged"
            },
            timeout: 60000,
            attestation: "none"
        }
    });

    const response = credential.response;
    const publicKey = response.getPublicKey();
    const alg = response.getPublicKeyAlgorithm();

    if (!publicKey) throw new Error("This device did not return a usable key.");

    await chrome.storage.local.set({
        fingerprint: {
            id: toBase64Url(credential.rawId),
            publicKey: toBase64(publicKey),
            alg: alg
        }
    });
}

async function hasFingerprint() {
    const data = await chrome.storage.local.get("fingerprint");
    return Boolean(data.fingerprint);
}

async function removeFingerprint() {
    await chrome.storage.local.remove("fingerprint");
}

// ECDSA signatures from WebAuthn are DER encoded; Web Crypto wants raw r||s
function derToRaw(der) {
    let i = 2;
    if (der[1] & 0x80) i = 2 + (der[1] & 0x7f);
    const readInt = function() {
        i++;                                  // 0x02 tag
        let len = der[i++];
        let int = der.slice(i, i + len);
        i += len;
        while (int.length > 32 && int[0] === 0) int = int.slice(1);
        const out = new Uint8Array(32);
        out.set(int, 32 - int.length);
        return out;
    };
    const r = readInt();
    const s = readInt();
    const raw = new Uint8Array(64);
    raw.set(r, 0);
    raw.set(s, 32);
    return raw;
}

// Ask the device for the fingerprint and verify the signed answer
async function verifyFingerprint() {
    const data = await chrome.storage.local.get("fingerprint");
    const saved = data.fingerprint;
    if (!saved) throw new Error("Fingerprint is not set up.");

    const challenge = crypto.getRandomValues(new Uint8Array(32));

    const assertion = await navigator.credentials.get({
        publicKey: {
            challenge: challenge,
            allowCredentials: [{
                type: "public-key",
                id: fromBase64Url(saved.id),
                transports: ["internal"]
            }],
            userVerification: "required",
            timeout: 60000
        }
    });

    const res = assertion.response;
    const clientDataBytes = new Uint8Array(res.clientDataJSON);
    const clientData = JSON.parse(new TextDecoder().decode(clientDataBytes));
    const authData = new Uint8Array(res.authenticatorData);

    // Same challenge, right type, right origin, and the device verified the user
    if (clientData.type !== "webauthn.get") return false;
    if (clientData.challenge !== toBase64Url(challenge)) return false;
    if (clientData.origin !== location.origin) return false;
    if ((authData[32] & 0x04) === 0) return false;

    // Verify the signature with the public key saved at setup
    const signedData = new Uint8Array(authData.length + 32);
    signedData.set(authData, 0);
    signedData.set(new Uint8Array(await crypto.subtle.digest("SHA-256", clientDataBytes)), authData.length);

    const spki = fromBase64(saved.publicKey);
    const signature = new Uint8Array(res.signature);

    if (saved.alg === -7) {
        const key = await crypto.subtle.importKey(
            "spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]
        );
        return crypto.subtle.verify(
            { name: "ECDSA", hash: "SHA-256" }, key, derToRaw(signature), signedData
        );
    }

    if (saved.alg === -257) {
        const key = await crypto.subtle.importKey(
            "spki", spki, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
        );
        return crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, signedData);
    }

    throw new Error("Unsupported key type.");
}
