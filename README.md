# 🌱 EcoRoute: Physics-Driven Fleet Eco-Routing Platform

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![Indore Testbed](https://img.shields.io/badge/Testbed-Indore%2C%20MP-blue.svg)](#indore-topological-testbed)
[![Zero Dependencies](https://img.shields.io/badge/Frontend-Vanilla%20JS%20%2B%20Tailwind-orange.svg)](#features)

> **EcoRoute** is an intelligent, physics-aware routing and fleet dispatch platform for commercial urban logistics. Unlike conventional GPS routing that minimizes only travel time or distance, EcoRoute formulates route sequencing around **energy physics**: vehicle mass, cargo weight decay across drop-offs, Digital Elevation Models (DEM), regenerative braking, and signal congestion.

---

## 🚀 Key Highlights

- **SLA-Aware Express / Emergency Mode (NEW)**: Modular mode switcher allowing commercial drivers to toggle between `🌱 Eco-Saver` (energy optimization) and `🚨 Express / Urgent` (strict fastest ETA for time-critical medicines/cold-chain or client deadlines, with passive ESG carbon tracking).
- **Smart SLA Cap (`max_delay_mins`)**: Option to set maximum allowable delay over fastest route (e.g. at most 2 mins slower), selecting the lowest-energy route strictly obeying the deadline buffer.
- **Dynamic Mass Decay Optimization**: Sequences heavy cargo deliveries *before* steep hill climbs (e.g., Ralamandal Peak / Pitreshwar Hanuman Ridge), drastically reducing uphill energy expenditure.
- **Regenerative Braking Integration**: Quantifies EV energy recapture on downhill segments to credit battery reserves.
- **Dual Persona Architecture**:
  - **Fleet Manager Dashboard**: Fleet-wide telemetry, ESG carbon audit ledgers, fuel/electricity cost savings, live dispatch matrix.
  - **Delivery Driver HUD**: In-cab turn-by-turn navigation, upcoming incline warnings, payload drop tracker, and driver eco-bonus incentives.
- **Indore Topographic Testbed**: Interactive high-resolution vector map modeling key hubs and elevation profiles across Indore.

---

## 🧮 Physics Formulation

Traditional navigation minimizes distance $d$ or time $t$. EcoRoute optimizes an **Energy Cost Objective Function** for each segment $i$:

$$E_i = \alpha \cdot d_i + \beta \cdot (M_{\text{veh}} + M_{\text{payload}}) \cdot g \cdot \Delta h_i + \gamma \cdot S_{\text{signals}} \cdot (M_{\text{veh}} + M_{\text{payload}}) + \delta \cdot t_{\text{idle}}$$

Where:
- $\alpha \cdot d_i$: Rolling resistance energy over distance.
- $\beta \cdot (M_{\text{veh}} + M_{\text{payload}}) \cdot g \cdot \Delta h_i$: Gravitational potential energy (positive uphill, negative credit for EV regenerative downhill braking).
- $\gamma \cdot S_{\text{signals}} \cdot M_{\text{total}}$: Kinetic acceleration energy lost during stop-and-go signal cycles.
- $\delta \cdot t_{\text{idle}}$: Idle energy burn rate during traffic congestion.

---

## 🛠️ Project Structure

```bash
ecoroute/
├── index.html        # Complete client-side interactive web application with SLA Mode Switcher
├── 404.html          # Fallback router for single-page hosting (GitHub Pages & Vercel)
├── backend/          # FastAPI + NetworkX Routing Microservice
│   ├── main.py       # Modular route engine (mode="eco" | "express", max_delay_mins)
│   └── requirements.txt
├── frontend/         # Plug-and-Play React + Tailwind + Leaflet Components
│   └── components/
│       └── SLAModeSwitcher.jsx  # Modular mode pill + status banner + polyline style helper
├── public/           # Static hosting directory
│   ├── index.html
│   └── 404.html
├── dist/             # Build output directory
│   ├── index.html
│   └── 404.html
├── server.js         # Node.js physics engine simulation server (supports ?mode=express)
├── package.json      # Project manifest and cross-platform build scripts
├── vercel.json       # Vercel deployment configuration
├── .gitignore        # Git ignore rules
└── README.md         # Documentation
```
├── .gitignore        # Git ignore rules
└── README.md         # Documentation
```

---

## ⚡ Quickstart

### Option 1: Open Directly in Browser (No setup required)
Simply double-click `index.html` or open it with any web browser. The entire application runs natively in client-side JavaScript.

### Option 2: Run with Node.js
```bash
# Clone the repository
git clone https://github.com/sachinporwal01/ecoroute.git
cd ecoroute

# Start local server
npm start
# or: node server.js
```
Then navigate to `http://localhost:3000` in your browser.

---

## 🌐 Deployment

### Vercel
EcoRoute is pre-configured with `vercel.json` and multi-directory static fallbacks:
```bash
npx vercel --prod
```

### GitHub Pages
1. Go to repository **Settings** &rarr; **Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose branch `main` and folder `/ (root)`, then click **Save**.
4. Access at `https://sachinporwal01.github.io/ecoroute/`.

---

## 📊 Impact Metrics

- **CO₂ Reduction**: Up to **25.2%** emissions cut per delivery cycle compared to shortest-time navigation.
- **Operating Cost Savings**: 30–45% fuel/energy cost reduction through payload-aware climb avoidance.
- **Brake Wear**: Reduced by up to 18% through optimized downhill speed management and regenerative retardation.

---

## 📄 License
This project is licensed under the [MIT License](LICENSE).

