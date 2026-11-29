"""
EcoRoute - SLA-Aware Express & Emergency Routing Engine (FastAPI + NetworkX)
Modular, plug-and-play routing service supporting:
1. Standard Eco Mode (default: mode="eco"): physics energy cost optimization
2. SLA-Aware Express / Emergency Mode (mode="express"): strict fastest ETA or smart SLA delay cap
"""

from typing import Optional, List, Dict, Any
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import networkx as nx

app = FastAPI(
    title="EcoRoute Physics & SLA-Aware Routing Engine",
    description="Intelligent fleet routing engine optimizing for lowest energy/CO2 or express SLA deadlines.",
    version="2.0.0"
)

# Enable CORS for local and web frontends
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ==========================================
# 1. Physics Parameters & Constants
# ==========================================
G = 9.81  # Gravity m/s^2
ROLLING_RESISTANCE_COEFF = 0.015  # Alpha
STOP_ACCEL_ENERGY_FACTOR = 0.00008  # Gamma (kWh per kg per stop)
ELECTRICITY_COST_PER_KWH = 7.5  # INR
DIESEL_COST_PER_LITER = 94.0  # INR

VEHICLE_PROFILES = {
    "ev_3w": {"name": "EV 3-Wheeler Cargo", "tare_kg": 420, "max_payload": 600, "is_ev": True, "base_co2_km": 0.08},
    "diesel_lcv": {"name": "Diesel Mini Truck", "tare_kg": 1400, "max_payload": 1000, "is_ev": False, "base_co2_km": 0.28},
    "ev_2w": {"name": "Electric 2-Wheeler", "tare_kg": 95, "max_payload": 150, "is_ev": True, "base_co2_km": 0.03},
    "cng_van": {"name": "CNG Delivery Van", "tare_kg": 980, "max_payload": 750, "is_ev": False, "base_co2_km": 0.16}
}

# ==========================================
# 2. Indore NetworkX Topographic Graph
# ==========================================
def build_indore_graph() -> nx.DiGraph:
    G = nx.DiGraph()
    
    # Nodes with Digital Elevation Model (DEM) altitudes
    nodes = {
        "vijay_nagar": {"name": "Vijay Nagar Logistics Hub", "lat": 22.7533, "lng": 75.8937, "alt": 545},
        "old_palasia": {"name": "Old Palasia Commercial Hub", "lat": 22.7244, "lng": 75.8839, "alt": 550},
        "chhappan_dukan": {"name": "56 Dukan Gourmet Corridor", "lat": 22.7215, "lng": 75.8790, "alt": 552},
        "rajwada": {"name": "Rajwada Heritage Core", "lat": 22.7186, "lng": 75.8554, "alt": 553},
        "annapurna": {"name": "Annapurna Road Sector", "lat": 22.6950, "lng": 75.8390, "alt": 558},
        "bilawali": {"name": "Bilawali Lake Bypass", "lat": 22.6840, "lng": 75.8750, "alt": 542},
        "tejaji_nagar": {"name": "Tejaji Nagar Junction", "lat": 22.6680, "lng": 75.8900, "alt": 575},
        "ralamandal_peak": {"name": "Ralamandal Sanctuary Peak", "lat": 22.6620, "lng": 75.9180, "alt": 620},
        "pitreshwar_ridge": {"name": "Pitreshwar Hanuman Ridge", "lat": 22.7480, "lng": 75.7920, "alt": 610},
    }
    for node_id, data in nodes.items():
        G.add_node(node_id, **data)
        
    # Directed Edges: (from, to, distance_km, free_flow_speed_kmh, signal_stops)
    edges = [
        # Direct arterial corridors (faster travel time, steep or heavy traffic signals)
        ("vijay_nagar", "ralamandal_peak", 13.5, 45, 6),
        ("vijay_nagar", "pitreshwar_ridge", 12.0, 42, 5),
        ("vijay_nagar", "old_palasia", 4.2, 38, 2),
        ("old_palasia", "chhappan_dukan", 1.8, 30, 2),
        ("chhappan_dukan", "rajwada", 3.2, 28, 4),
        ("rajwada", "annapurna", 3.8, 32, 3),
        ("rajwada", "bilawali", 4.5, 36, 2),
        ("bilawali", "tejaji_nagar", 3.2, 40, 1),
        ("tejaji_nagar", "ralamandal_peak", 3.0, 32, 1),
        ("annapurna", "pitreshwar_ridge", 5.5, 38, 2),
        ("old_palasia", "bilawali", 5.2, 40, 2),
    ]
    
    # Add bidirectional edges with altitude delta & travel times
    for u, v, dist_km, speed_kmh, signals in edges:
        alt_u = nodes[u]["alt"]
        alt_v = nodes[v]["alt"]
        delta_alt = alt_v - alt_u
        travel_time_mins = (dist_km / speed_kmh) * 60.0 + (signals * 0.75)
        
        G.add_edge(u, v,
                   distance_km=dist_km,
                   travel_time_mins=travel_time_mins,
                   delta_alt_meters=delta_alt,
                   signal_stops=signals)
        
        G.add_edge(v, u,
                   distance_km=dist_km,
                   travel_time_mins=travel_time_mins,
                   delta_alt_meters=-delta_alt,
                   signal_stops=signals)
                   
    return G

ROAD_GRAPH = build_indore_graph()

# ==========================================
# 3. Physics Cost Objective Calculator
# ==========================================
def compute_edge_physics_cost(edge_data: Dict[str, Any], vehicle_key: str, payload_kg: float) -> Dict[str, float]:
    veh = VEHICLE_PROFILES.get(vehicle_key, VEHICLE_PROFILES["ev_3w"])
    total_mass = veh["tare_kg"] + float(payload_kg)
    dist_km = edge_data["distance_km"]
    delta_h = edge_data["delta_alt_meters"]
    signals = edge_data["signal_stops"]

    # 1. Rolling resistance
    rolling_kwh = (ROLLING_RESISTANCE_COEFF * total_mass * G * (dist_km * 1000)) / (3.6 * 1e6)

    # 2. Gravity / Elevation incline or downhill regen
    incline_kwh = 0.0
    if delta_h > 0:
        incline_kwh = (total_mass * G * delta_h) / (3.6 * 1e6 * 0.85)  # 85% powertrain efficiency
    elif delta_h < 0 and veh["is_ev"]:
        regen_eff = 0.40  # 40% regen energy recapture
        incline_kwh = -1.0 * (total_mass * G * abs(delta_h) * regen_eff) / (3.6 * 1e6)

    # 3. Stop-and-go acceleration kinetic energy
    stop_go_kwh = signals * STOP_ACCEL_ENERGY_FACTOR * total_mass

    total_kwh = max(0.01, rolling_kwh + incline_kwh + stop_go_kwh)

    # Emissions & Cost
    if veh["is_ev"]:
        co2_kg = total_kwh * 0.72  # India grid average ~0.72 kg CO2 / kWh
        cost_inr = total_kwh * ELECTRICITY_COST_PER_KWH
    else:
        diesel_liters = total_kwh * 0.28
        co2_kg = diesel_liters * 2.68
        cost_inr = diesel_liters * DIESEL_COST_PER_LITER

    return {
        "energy_kwh": total_kwh,
        "co2_kg": co2_kg,
        "cost_inr": cost_inr
    }

# ==========================================
# 4. Response Pydantic Models
# ==========================================
class RouteResponse(BaseModel):
    mode: str
    sla_priority_active: bool
    max_delay_mins: Optional[float]
    origin: str
    destination: str
    path: List[str]
    path_names: List[str]
    duration_mins: float
    distance_km: float
    energy_kwh_or_fuel: float
    co2_kg: float
    cost_inr: float
    savings_vs_fastest_co2_pct: Optional[float] = 0.0
    sla_status_banner: str

# ==========================================
# 5. Core Routing Endpoint
# ==========================================
@app.get("/api/route", response_model=RouteResponse)
@app.get("/api/calculate-routes", response_model=RouteResponse)
def get_route(
    origin: str = "vijay_nagar",
    destination: str = "ralamandal_peak",
    mode: str = "eco",
    max_delay_mins: Optional[float] = None,
    vehicle_type: str = "ev_3w",
    payload_kg: float = 550.0
):
    if origin not in ROAD_GRAPH.nodes or destination not in ROAD_GRAPH.nodes:
        origin = "vijay_nagar"
        destination = "ralamandal_peak"

    # Pre-calculate edge physics weights for current vehicle & payload
    for u, v, d in ROAD_GRAPH.edges(data=True):
        cost_info = compute_edge_physics_cost(d, vehicle_type, payload_kg)
        d["physics_energy_kwh"] = cost_info["energy_kwh"]

    # 1. Compute fastest route (travel_time) as baseline benchmark
    fastest_path = nx.dijkstra_path(ROAD_GRAPH, origin, destination, weight="travel_time_mins")
    fastest_time = sum(ROAD_GRAPH[u][v]["travel_time_mins"] for u, v in zip(fastest_path[:-1], fastest_path[1:]))

    # 2. Determine target path based on mode
    sla_active = False
    chosen_path = []

    if mode == "express":
        sla_active = True
        if max_delay_mins is not None and max_delay_mins > 0:
            # Smart SLA Cap: find lowest-energy path with travel_time <= fastest_time + max_delay_mins
            cutoff_time = fastest_time + max_delay_mins
            candidate_paths = list(nx.all_simple_paths(ROAD_GRAPH, origin, destination, cutoff=6))
            valid_candidates = []
            for p in candidate_paths:
                t = sum(ROAD_GRAPH[u][v]["travel_time_mins"] for u, v in zip(p[:-1], p[1:]))
                if t <= cutoff_time:
                    e = sum(ROAD_GRAPH[u][v]["physics_energy_kwh"] for u, v in zip(p[:-1], p[1:]))
                    valid_candidates.append((e, t, p))
            if valid_candidates:
                valid_candidates.sort(key=lambda x: x[0])  # Min energy within SLA cap
                chosen_path = valid_candidates[0][2]
            else:
                chosen_path = fastest_path
        else:
            # Strict Fastest Path
            chosen_path = fastest_path
    else:
        # Default Standard Eco Mode (mode="eco"): minimize energy_kwh
        chosen_path = nx.dijkstra_path(ROAD_GRAPH, origin, destination, weight="physics_energy_kwh")
        sla_active = False

    # 3. Evaluate physics metrics along chosen path (ensuring passive carbon tracking)
    total_distance = sum(ROAD_GRAPH[u][v]["distance_km"] for u, v in zip(chosen_path[:-1], chosen_path[1:]))
    total_time = sum(ROAD_GRAPH[u][v]["travel_time_mins"] for u, v in zip(chosen_path[:-1], chosen_path[1:]))
    total_energy = sum(ROAD_GRAPH[u][v]["physics_energy_kwh"] for u, v in zip(chosen_path[:-1], chosen_path[1:]))

    # Fastest path energy for comparison
    fastest_energy = sum(ROAD_GRAPH[u][v]["physics_energy_kwh"] for u, v in zip(fastest_path[:-1], fastest_path[1:]))

    veh = VEHICLE_PROFILES.get(vehicle_type, VEHICLE_PROFILES["ev_3w"])
    if veh["is_ev"]:
        total_co2 = total_energy * 0.72
        fastest_co2 = fastest_energy * 0.72
        cost_inr = total_energy * ELECTRICITY_COST_PER_KWH
    else:
        diesel_liters = total_energy * 0.28
        total_co2 = diesel_liters * 2.68
        fastest_co2 = (fastest_energy * 0.28) * 2.68
        cost_inr = diesel_liters * DIESEL_COST_PER_LITER

    # Savings calculation
    savings_pct = 0.0
    if fastest_co2 > total_co2 and fastest_co2 > 0:
        savings_pct = round(((fastest_co2 - total_co2) / fastest_co2) * 100, 1)

    if sla_active:
        banner = "Express SLA Mode Active: Prioritizing fastest arrival over fuel savings (CO2 still logged)."
    else:
        banner = "Standard Eco-Saver Active: Optimizing route for lowest energy, topography incline avoidance & maximum regen."

    path_names = [ROAD_GRAPH.nodes[n]["name"] for n in chosen_path]

    return RouteResponse(
        mode=mode,
        sla_priority_active=sla_active,
        max_delay_mins=max_delay_mins,
        origin=origin,
        destination=destination,
        path=chosen_path,
        path_names=path_names,
        duration_mins=round(total_time, 1),
        distance_km=round(total_distance, 2),
        energy_kwh_or_fuel=round(total_energy, 2),
        co2_kg=round(total_co2, 2),
        cost_inr=round(cost_inr, 2),
        savings_vs_fastest_co2_pct=savings_pct,
        sla_status_banner=banner
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
