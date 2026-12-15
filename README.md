# Website Lock

A Chrome extension that locks websites behind your fingerprint or a master password. When you open a locked site, a Spider-Man web drops down with a card hanging from it. Unlock it and the web is cut, the card falls, and the site opens.

## Features

- **Lock any website.** Locking `example.com` also locks its subdomains, such as `mail.example.com`.
- **Fingerprint first.** The lock screen asks for your fingerprint straight away.
- **Password fallback.** After 5 failed fingerprint attempts, the master password box appears. If no fingerprint is set up, the password box shows immediately.
- **Spider-Man lock screen.** A silk thread drops from the top, Spider-Man hangs from it with the card, and the background cross-fades between two scenes with slow drift and mouse parallax. Click Spider-Man to make him swing.
- **Cut animation.** A correct unlock slashes the thread, and Spider-Man and the card fall off the screen.
- **Local only.** Nothing leaves your browser, and the password is stored as a salted PBKDF2 hash (SHA-256, 310,000 iterations).
- **Reduced motion.** If your system has "reduce motion" turned on, the animations are skipped.

## Folder structure

```
website-lock/
├── manifest.json     Extension settings (Manifest V3)
├── background.js     Watches navigation and redirects locked sites to the lock page
├── popup.html        Toolbar popup: master password, fingerprint, locked sites
├── popup.js
├── lock.html         The lock screen (web, Spider-Man, card)
├── lock.js           Fingerprint-first flow, password check, cut animation
├── enroll.html       Fingerprint setup page (opens in a normal tab)
├── enroll.js
├── shared.js         Password hashing and fingerprint (WebAuthn) helpers
├── style.css         Styles for the lock page, setup page and popup
└── images/
    ├── hanging.png   Spider-Man cut-out hanging from the web
    ├── suit.webp     Background scene 1
    └── duo.webp      Background scene 2
```

## Install

1. Put all the files above in one folder, keeping the `images` folder.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the folder.
5. Pin the extension from the puzzle-piece menu so the icon is easy to reach.

After changing any file, click the reload icon on the extension's card in `chrome://extensions`.

## First-time setup

1. **Set a master password.** Click the extension icon, enter a password of at least 8 characters, and click **Set Password**. This can only be done once.
2. **Set up fingerprint (optional).**
   - Click **Set up fingerprint** in the popup. It opens a new tab, because the popup would close when the device prompt appears.
   - Enter your master password, click **Enable fingerprint**, and scan when your device asks.
3. **Add websites.** Type a domain such as `example.com` and click **Add Website**.

## Using it

Open a locked website. The web drops down and your device asks for your fingerprint.

| What happens | Result |
| --- | --- |
| Fingerprint accepted | The web is cut and the site opens |
| Fingerprint fails or is cancelled | The card shakes and shows "Attempt 2 of 5". Tap the fingerprint circle to retry |
| 5 failed attempts | The password box appears |
| Correct password | The web is cut and the site opens |
| Wrong password | The card shakes and shows an error |

To unlock a site for good, open the popup and click **Remove** next to it. To remove the fingerprint, click **Remove** in the Fingerprint section.

## How it works

- `background.js` listens for main-page navigations. If the address belongs to a locked site and a master password exists, it saves the original address for that tab and redirects the tab to `lock.html`.
- After a successful unlock, `lock.js` allows that exact navigation once, plays the cut animation, then sends the tab on to the original address.
- Fingerprint uses WebAuthn with the device's built-in authenticator (Windows Hello, Touch ID, Android biometrics). The extension never sees your fingerprint. It stores only a public key, and checks the device's signed answer against that key.
- The failed-attempt count is stored per tab, so reloading the lock page doesn't reset it.

## Customising

| To change | Where |
| --- | --- |
| Number of fingerprint attempts | `MAX_ATTEMPTS` in `lock.js` |
| Thread length | `--len` on the `.hang` element in `lock.html` |
| Accent colour | `--red` and `--red-hover` at the top of `style.css` |
| Background switch time | the `8000` (milliseconds) in `lock.js` |
| Background framing | `--pos` and `--size` on the `.bg-layer[data-scene=...]` lines in `style.css` |
| Backgrounds | Replace the files in `images/`, or add layers in `lock.html` and matching `data-scene` rules in `style.css` |

## Limitations and notes

- **Locks on navigation.** A tab that is already open on a locked site is not locked until it navigates. Only `http` and `https` pages are covered.
- **Not a security boundary.** The popup lets anyone with access to your browser add or remove locked sites without the password. This is a convenience lock, not protection against a determined person on your computer.
- **Fingerprint depends on the device.** The device decides what counts as a scan. A laptop without a fingerprint reader may ask for a face scan or PIN instead. If the device can't do it, the lock page goes straight to the password.
- **Forgotten password.** There is no recovery. Remove the extension and install it again to clear the saved data.
- **Incognito.** Locking works in incognito only if you allow the extension there in `chrome://extensions` (Details, then "Allow in Incognito").
- **Untested.** The extension has not been tested in a real browser. Check the fingerprint flow on your own machine first.
- **Images.** The Spider-Man images belong to Marvel. They are included for personal use only. Don't redistribute or publish the extension with them.

## Troubleshooting

- **The lock page is blank or unstyled.** Check that every file, including `images/`, is in the folder, then reload the extension.
- **Fingerprint prompt doesn't appear.** Make sure Windows Hello, Touch ID or your phone's biometrics is set up on the device. Then use **Set up again** in the popup.
- **Locked site opens without a prompt.** Check that a master password is set and the domain is in the list, then reload the extension.
- **Errors.** Open `chrome://extensions`, click **Errors** on the extension's card, or right-click the lock page and choose **Inspect**.
