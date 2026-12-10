# VoidHop section-based asset loading (v26)

This update keeps the initial visit light and loads each section's assets when that section is opened.

## Loading behavior

- **Initial boot/menu:** loads only the menu scene models, core menu artwork, the equipped menu song, and menu button sounds.
- **Shop:** displays a full-screen progress overlay while cosmetic preview images load. A selected 3D preview displays a local `LOADING 3D PREVIEW…` status while its GLB is fetched. Preview models are loaded only when selected.
- **Game:** displays a progress overlay while loading the equipped ball model/ring, equipped tile bundle, game world models, HUD icons, common run sounds, and the run music.
- **Inventory:** preloads item artwork before opening, both from the main menu and from the pause menu.
- **Void Pass:** preloads reward artwork before opening. Selecting a 3D reward shows a loading status in the preview area while its model loads.
- **Changing a tile bundle during a run:** displays a progress overlay while the bundle's platform models load and then applies them to the active game.
- **Other configured sound effects:** load on first use and are reused for the rest of the session.

The shared image/PlayCanvas resource cache prevents the same asset from being fetched again during the same page session. The service worker cache has been bumped to `voidhop-offline-v26` so clients fetch these updated files.

## Deployment

Publish the updated website files, especially:

- `js/main.js`
- `js/audioManager.js`
- `js/assetLoader.js`
- `js/loadingScreen.js`
- `js/shop.js`
- `js/skinViewer.js`
- `js/battlepass.js`
- `js/pauseMenu.js`
- `css/voidUI.css`
- `sw.js`

No Supabase SQL migration or Edge Function redeployment is required for this client-side loading change.

After publishing, reload the site once and allow the v26 service worker to activate. The first visit to each section downloads its needed assets; later visits can reuse browser/service-worker caches.
