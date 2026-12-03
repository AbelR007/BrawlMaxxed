# BrawlMaxxed

> **Status: Work in Progress (v1.0.0)** — The core Ranked Draft Engine, 111×111 Matchup Matrix, and SQLite WASM match logger are functional, while the UI/visual design is actively being refined.

**A 100% client-side, zero-latency Brawl Stars Ranked Draft Coach** powered by an in-browser **SQLite (`sql.js` WASM)** database and a multi-layered min-maxing scoring engine.

![Version](https://img.shields.io/badge/version-1.0.0-06b6d4?style=flat-square)
![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8?style=flat-square&logo=tailwindcss&logoColor=white)
![SQLite WASM](https://img.shields.io/badge/SQLite-WASM-003b57?style=flat-square&logo=sqlite&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)

---

## Overview

**BrawlMaxxed** helps you win Ranked drafts before the match even starts. Everything runs locally in your browser with zero backend latency—from **111×111 head-to-head matchup calculations** to **persistent SQLite match history** that adapts draft recommendations to your personal strengths and nemesis brawlers.

## Key Features

- **Real-Time Ranked Draft Coach**
  - Scores every eligible brawler based on **map geometry** (open vs. walled, bush density, wall-break value), **mode affinity**, **pick order** (`1st`, `2nd/3rd`, `4th/5th`, `6th` last pick), **ally synergy**, and **enemy counters**.
  - **My PRIME Team Priority:** Always surfaces your highest-scoring comfort pick from your customizable PRIME roster as `#1`, followed by top PRIME and S-tier meta counters.
  - **15s Ranked Draft Timer:** Optional countdown mode built for live Ranked lobbies.

- **3-Category Macro RPS & 111×111 Matchup Lab**
  - Models the macro tactical triangle: **Anti-Tank $\succ$ Aggressive $\succ$ Control $\succ$ Anti-Tank**.
  - Combines macro RPS, class counter matrices, direct hard-counter overrides, tag interactions (`anti-dive`, `wall-break`, `thrower`, `sniper`, `aggro-tank`), and Nov 2026 balance meta deltas.

- **Team Comp Metrics & Win Probability**
  - Compares your team vs. the enemy comp across 4 quantified metrics (`0–100`): **Meta & Map Fit**, **Matchup Edge**, **3-Category Synergy**, and **Draft Agency**, plus a live **Win%** estimate.
  - Generates a **Match Playbook** tailored to the drafted compositions.

- **In-Browser SQLite (`sql.js` WASM) Match Logger & Analytics**
  - Log Best-of-3 set scores (`2-0`, `2-1`, `1-2`, `0-2`), KDA, damage, and MVP status via **QuickStatPad** or **Add Match**.
  - Calculates smoothed **Personal Mastery** deltas (`-12` to `+18`), **Map-Specific Mastery**, **Upset Win** bonuses, and **Nemesis Alerts** (automatically boosting ban priority for enemies you struggle against).

> For the full mathematical breakdown of the scoring engine, see [ALGORITHM.md](./ALGORITHM.md).

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React
- **Database:** `sql.js` (SQLite compiled to WebAssembly, persisted in `localStorage`)
- **Build & Tooling:** Vite 6, TypeScript (`tsc -b`)
- **Deployment:** Static SPA ready for **GitHub Pages** via GitHub Actions

---

## Project Structure

```text
BrawlMaxxed/
├── .github/workflows/
│   └── deploy.yml              # GitHub Actions workflow for GitHub Pages
├── public/
│   └── sql-wasm.wasm           # SQLite WebAssembly binary
├── scripts/                    # Matchup verification utilities
├── src/
│   ├── components/             # Draft UI, AnalyticsPage, MatchupLabPage, Modals, Radar Chart
│   ├── data/                   # Brawler roster, core identities, and Ranked maps
│   ├── engine/
│   │   ├── draftEngine.ts      # Candidate scoring & playbook generation
│   │   ├── matchupEngine.ts    # 3-category RPS, 111x111 matchups, team comp metrics
│   │   ├── matchHistoryEngine.ts # Personal mastery, nemesis detection, streak tracking
│   │   └── sqliteDb.ts         # In-browser SQLite WASM schema & persistence
│   ├── App.tsx                 # Main application shell & draft state
│   ├── types.ts                # Shared TypeScript interfaces
│   └── main.tsx                # Entry point
├── ALGORITHM.md                # Detailed scoring & mastery math
├── index.html
├── package.json
└── vite.config.ts
```

---

## Getting Started

### Prerequisites

- **Node.js** `20+`
- **npm** `10+`

### Local Development

```bash
# 1. Install dependencies
npm install

# 2. Start the Vite dev server
npm run dev
```

### Production Build & Preview

```bash
# Type-check and build to dist/
npm run build

# Preview the production build locally
npm run preview
```

---

## Deploying to GitHub Pages

This repository includes a pre-configured GitHub Actions workflow at [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) and relative asset paths (`base: './'` in `vite.config.ts`).

1. Push the repository to GitHub on the `main` branch.
2. Open your repository **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Every push to `main` will automatically build and deploy the app to `https://<your-username>.github.io/<your-repo-name>/`.

---

## License

This project is licensed under the [MIT License](./LICENSE).
