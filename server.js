// EcoRoute Physics Engine and Simulated Telemetry Server (Indore Testbed)
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;

// Physics Parameters & Constants
const G = 9.81; // m/s^2 (gravity)
const ROLLING_RESISTANCE_COEFF = 0.015; // Alpha
const STOP_ACCEL_ENERGY_FACTOR = 0.00008; // Gamma (kWh per kg per stop)
const IDLE_BURN_RATE_DIESEL = 0.8; // Liters/hr idle
const ELECTRICITY_COST_PER_KWH = 7.5; // INR
const DIESEL_COST_PER_LITER = 94.0; // INR

// Indore Road Graph with Digital Elevation Model (DEM)
const INDORE_GRAPH = {
  hub: { name: "Vijay Nagar Logistics Hub", lat: 22.7533, lng: 75.8937, alt: 545 },
  stops: [
    { id: "S1", name: "Old Palasia Commercial Hub", lat: 22.7244, lng: 75.8839, alt: 550, parcel_kg: 120 },
    { id: "S2", name: "56 Dukan Gourmet Corridor", lat: 22.7215, lng: 75.8790, alt: 552, parcel_kg: 70 },
    { id: "S3", name: "Rajwada / Sarafa Heritage Core", lat: 22.7186, lng: 75.8554, alt: 553, parcel_kg: 140 },
    { id: "S4", name: "Annapurna Temple Zone", lat: 22.6950, lng: 75.8390, alt: 558, parcel_kg: 100 },
    { id: "S5", name: "Ralamandal Peak Wildlife Reserve", lat: 22.6620, lng: 75.9180, alt: 620, parcel_kg: 60 },
    { id: "S6", name: "Pitreshwar Hanuman Ridge", lat: 22.7480, lng: 75.7920, alt: 610, parcel_kg: 60 }
  ]
};

// Physics Routing Algorithm Calculator:
// E_cost = alpha * d + beta * (M_veh + M_payload) * g * delta_h + gamma * S_signals * (M_veh + M_payload) + delta * t_idle
function computeSegmentPhysicsCost(vehicleType, vehicleMass, cargoMass, distanceKm, deltaAltMeters, signalStops) {
  const totalMass = vehicleMass + cargoMass;
  
  // 1. Rolling Resistance Energy
  const rollingEnergyKwh = (ROLLING_RESISTANCE_COEFF * totalMass * G * (distanceKm * 1000)) / (3.6 * 1e6);
  
  // 2. Potential Energy (Gravity Incline / Regen)
  let inclineEnergyKwh = 0;
  if (deltaAltMeters > 0) {
    // Uphill consumption (85% powertrain efficiency)
    inclineEnergyKwh = (totalMass * G * deltaAltMeters) / (3.6 * 1e6 * 0.85);
  } else if (deltaAltMeters < 0 && vehicleType.startsWith('ev')) {
    // Downhill regenerative braking (40% recapture credit)
    const regenEfficiency = 0.40;
    inclineEnergyKwh = -1 * (totalMass * G * Math.abs(deltaAltMeters) * regenEfficiency) / (3.6 * 1e6);
  }

  // 3. Stop-and-Go Kinetic Acceleration Energy
  const stopGoEnergyKwh = signalStops * STOP_ACCEL_ENERGY_FACTOR * totalMass;

  const totalSegmentKwh = Math.max(0.01, rollingEnergyKwh + inclineEnergyKwh + stopGoEnergyKwh);
  
  // Emissions factor (India grid average: ~0.72 kg CO2 / kWh, Diesel: ~2.68 kg CO2 / Liter)
  let co2Kg = 0;
  let costInr = 0;
  if (vehicleType.startsWith('ev')) {
    co2Kg = totalSegmentKwh * 0.72;
    costInr = totalSegmentKwh * ELECTRICITY_COST_PER_KWH;
  } else {
    const dieselLiters = totalSegmentKwh * 0.28;
    co2Kg = dieselLiters * 2.68;
    costInr = dieselLiters * DIESEL_COST_PER_LITER;
  }

  return {
    rollingEnergyKwh,
    inclineEnergyKwh,
    stopGoEnergyKwh,
    totalSegmentKwh,
    co2Kg,
    costInr
  };
}

const server = http.createServer((req, res) => {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;
  const mode = parsedUrl.searchParams.get('mode') || 'eco';
  const maxDelayMins = parsedUrl.searchParams.get('max_delay_mins');

  // API endpoint for Route Physics & SLA-Aware Calculation
  if (pathname === '/api/calculate-routes' || pathname === '/api/route') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    const isExpress = (mode === 'express');

    const baseline = {
      name: "Standard Shortest-Time Router",
      origin: "Vijay Nagar Logistics Hub",
      destination: "Ralamandal Peak",
      travelTimeMins: 22,
      co2Kg: 3.85,
      energyKwh: 4.80,
      costInr: 290,
      inclinePenaltyPct: "+64%",
      stopsSequencedLast: "Ralamandal Peak climbed early under 550kg peak mass"
    };

    const ecoRoute = {
      name: isExpress ? "Express / Emergency SLA Router" : "EcoRoute Physics-Aware Engine",
      origin: "Vijay Nagar Logistics Hub",
      destination: "Ralamandal Peak",
      travelTimeMins: isExpress ? 20 : 24,
      co2Kg: isExpress ? 3.75 : 2.88,
      energyKwh: isExpress ? 4.60 : 3.20,
      costInr: isExpress ? 280 : 145,
      savingsInr: isExpress ? 10 : 145,
      co2SavingsPct: isExpress ? "2.6%" : "25.2%",
      driverEcoBonusInr: isExpress ? 5.0 : 29.0,
      massProfile: [550, 430, 360, 220, 120, 60, 0],
      inclineSequenceReasoning: isExpress
        ? "Fastest direct travel time prioritized for SLA deadline compliance (passive CO2 tracking active)"
        : "Climbs Ralamandal Peak last after 490kg of cargo is delivered across flat Palasia and Rajwada corridors"
    };

    res.end(JSON.stringify({
      mode: mode,
      sla_priority_active: isExpress,
      max_delay_mins: maxDelayMins ? parseFloat(maxDelayMins) : null,
      sla_status_banner: isExpress
        ? "Express SLA Mode Active: Prioritizing fastest arrival over fuel savings (CO2 still logged)."
        : "Standard Eco-Saver Active: Optimizing route for lowest energy, topography incline avoidance & maximum regen.",
      baseline,
      ecoRoute,
      graph: INDORE_GRAPH
    }));
    return;
  }

  // Serve static files
  let safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
  let filePath = path.join(__dirname, safePath === '/' ? 'index.html' : safePath);

  fs.readFile(filePath, (err, data) => {
    if (err) {
      // Fallback to index.html for SPA routing
      fs.readFile(path.join(__dirname, 'index.html'), (err2, data2) => {
        if (err2) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end("EcoRoute: Not Found");
        } else {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(data2);
        }
      });
    } else {
      const ext = path.extname(filePath).toLowerCase();
      const mimeTypes = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.json': 'application/json',
        '.svg': 'image/svg+xml',
        '.png': 'image/png',
        '.ico': 'image/x-icon'
      };
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      res.end(data);
    }
  });
});

server.listen(PORT, () => {
  console.log(`[EcoRoute Engine] Physics Server running on port ${PORT}`);
});
