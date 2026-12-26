# ASCII Art Live Player (Web)

A static website that renders the ASCII art video **live in the browser** when you click **START** — complete with the scatter-in particle reveal, crisp monochrome playback, close-up zoom-in, and a live code-trace console.

- **No backend or build step required** (100% static HTML/CSS/JS)
- **No audio**
- **Works locally** (double-click `index.html`) and **on GitHub Pages**

## Publish live on GitHub Pages

1. Create a new empty repository on GitHub (e.g. `ascii-art-player`).
2. Push the contents of this `ascii-web` folder to the repo:
   ```powershell
   cd "c:\Users\seema\OneDrive\Desktop\New folder (5)\ascii-web"
   git init
   git add .
   git commit -m "Add live ASCII art player website"
   git branch -M main
   git remote add origin https://github.com/<YOUR-USERNAME>/<YOUR-REPO>.git
   git push -u origin main
   ```
3. On GitHub, open your repository **Settings → Pages**:
   - **Source:** Deploy from a branch
   - **Branch:** `main` / `/ (root)`
   - Click **Save**

Your site will go live in ~1 minute at:
`https://<YOUR-USERNAME>.github.io/<YOUR-REPO>/`

## Controls
- **START** button — Begins the live ASCII render
- **Pause / Resume** (or **`SPACE`**)
- **Replay** (or **`R`**)
- **Hide / Show Trace** — Toggle the live code trace console
