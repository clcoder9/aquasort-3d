# AquaSort 3D — Photorealistic Bottle Puzzle PWA

A photorealistic 3D liquid sorting puzzle game built with Three.js, Vite, and modern Progressive Web App technologies.

**Live Demo:** [https://clcoder9.github.io/aquasort-3d/](https://clcoder9.github.io/aquasort-3d/)

## ✨ Features

- **1,000+ Procedurally Solvable Levels**: Generated with a seeded reverse-shuffle engine, ensuring 100% solvability without deadlocks.
- **Mystery Fluid Layers**: Unknown fluid layers masked with glowing `?` badges that reveal their vibrant true colors when uncovered.
- **Photorealistic Three.js Visuals**: Physical transmission glass refraction, liquid meniscus, specular highlights, dynamic pouring stream arcs, and contact shadows.
- **3 Dynamic Environmental Backdrops**:
  - Sunlit Marble Kitchen
  - Bamboo Zen Garden
  - Botanical Greenhouse Conservatory
- **Player Assistance Systems**:
  - Unlimited Undo (`↩️`)
  - +1 Extra Bottle helper (max 2 per level, star rating penalty)
  - Smart Hint (`💡`) powered by a BFS solver
  - Give Up / Auto-Solve Playback / Skip Level (`🏳️`)
- **Long-Term Retention**:
  - Level select grid (1–1,000) with 1–3 star ratings
  - Daily Challenge mode with date-based streaks (`🔥`)
  - Unlockable bottle shapes (Classic Vial, Erlenmeyer Flask, Potion Orb, Crystal Decanter)
  - Unlockable fluid themes (Vibrant Jewels, Cyber Neon, Pastel Dreams)
- **Offline PWA**: Full service worker caching and manifest for home-screen installation on mobile and desktop.
- **Procedural Audio & Haptics**: Realistic fluid trickles, glass clinks, and victory chimes synthesized via Web Audio API + Mobile Vibration API.

## 🚀 Running and Stopping the Server

### Option A: Double-Click Scripts (Windows Explorer)
- **Start:** Double-click [`start-server.bat`](./start-server.bat)
- **Stop:** Double-click [`stop-server.bat`](./stop-server.bat)

### Option B: Terminal (PowerShell / Command Prompt)
```powershell
# Start the server (Port 5200)
.\start.ps1
# or
npm start

# Stop the server anytime
.\stop.ps1
# or
npm run stop
```

Once started, open [http://localhost:5200](http://localhost:5200) in your browser.
