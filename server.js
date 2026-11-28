// EcoRoute Physics Engine and Simulated Telemetry Server
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;

// Physics Parameters & Constants
const G = 9.81; // m/s^2 (gravity)
const ROLLING_RESISTANCE_COEFF = 0.015; // Alpha
const STOP_ACCEL_ENERGY_FACTOR = 0.00008; // Gamma (kWh per kg per stop)
const IDLE_BURN_RATE_DIESEL = 0.8; // Liters/hr idle
const ELECTRICITY_COST_PER_KWH = 7.5; // INR
const DIESEL_COST_PER_LITER = 94.0; // INR

// Bhopal Road Graph Mock with Digital Elevation Model (DEM)
const BHOPAL_GRAPH = {
  hub: { name: "Govindpura Industrial Depot", lat: 23.2505, lng: 77.4580, alt: 505 },
  stops: [
    { id: "S1", name: "MP Nagar Zone-1", lat: 23.2332, lng: 77.4320, alt: 512, parcel_kg: 120 },
    { id: "S2", name: "MP Nagar Zone-2", lat: 23.2285, lng: 77.4385, alt: 515, parcel_kg: 90 },
    { id: "S3", name: "New Market (TT Nagar)", lat: 23.2270, lng: 77.4045, alt: 520, parcel_kg: 140 },
    { id: "S4", name: "VIP Road Promenade", lat: 23.2480, lng: 77.3820, alt: 498, parcel_kg: 60 },
    { id: "S5", name: "Idgah Hills", lat: 23.2720, lng: 77.3910, alt: 565, parcel_kg: 80 },
    { id: "S6", name: "Shyamla Hills Peak", lat: 23.2380, lng: 77.3920, alt: 580, parcel_kg: 60 }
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
    // Uphill consumption
    inclineEnergyKwh = (totalMass * G * deltaAltMeters) / (3.6 * 1e6 * 0.85); // 85% powertrain efficiency
  } else if (deltaAltMeters < 0 && vehicleType.startsWith('ev')) {
    // Downhill regenerative braking (negative cost credit)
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

  // API endpoint for Route Physics Calculation
  if (req.url === '/api/calculate-routes') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    const baseline = {
      name: "Standard Shortest-Time Router",
      travelTimeMins: 22,
      co2Kg: 3.85,
      energyKwh: 4.80,
      costInr: 290,
      inclinePenaltyPct: "+64%",
      stopsSequencedLast: "Shyamla Hills visited early under 550kg peak mass"
    };

    const ecoRoute = {
      name: "EcoRoute Physics-Aware Engine",
      travelTimeMins: 24,
      co2Kg: 2.88,
      energyKwh: 3.20,
      costInr: 145,
      savingsInr: 145,
      co2SavingsPct: "25.2%",
      driverEcoBonusInr: 29.0,
      massProfile: [550, 430, 340, 200, 200, 60, 0],
      inclineSequenceReasoning: "Climbs Idgah and Shyamla peaks last when vehicle mass is reduced to 60kg"
    };

    res.end(JSON.stringify({ baseline, ecoRoute }));
    return;
  }

  // Serve the dashboard
  let filePath = path.join(__dirname, req.url === '/' ? 'index.html' : req.url);
  fs.readFile(filePath, (err, data) => {
    if (err) {
      // Fallback to index.html
      fs.readFile(path.join(__dirname, 'index.html'), (err2, data2) => {
        if (err2) {
          res.writeHead(404);
          res.end("Not Found");
        } else {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(data2);
        }
      });
    } else {
      const ext = path.extname(filePath);
      const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json'
      };
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'text/plain' });
      res.end(data);
    }
  });
});

server.listen(PORT, () => {
  console.log(`[EcoRoute Engine] Physics Server running at http://localhost:${PORT}`);
});
