"""HTTP API for warehouse data, route optimization, benchmarks, and AI helpers."""

import os
from typing import List
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from pydantic import BaseModel

load_dotenv()

# These imports share one MongoDB connection and reuse the algorithm/AI modules.
from db.mongo import warehouses_col, products_col, orders_col
from core.grid import WarehouseGraph3D
from core.routing import OrderRouteOptimizer
from core.benchmark import run_complexity_benchmark
from ai.assistant import parse_natural_language_order, analyze_route_and_chat

app = FastAPI(
    title="AI-Powered 3D Smart Warehouse Route Optimizer",
    version="1.0.0",
)

# Comma-separated origins allow local and deployed frontends without code edits.
allowed_origins = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "*").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class OptimizeRequest(BaseModel):
    """Request body for comparing route strategies for a list of product SKUs."""

    skus: List[str]
    # Keep the existing demo warehouse as the default for current clients.
    warehouse_id: str = "WH-3D-01"


class NaturalLanguageOrderRequest(BaseModel):
    """Request body for resolving a natural-language request to catalog SKUs."""

    prompt: str
    warehouse_id: str = "WH-3D-01"


class ChatRequest(BaseModel):
    """Question and route-comparison metrics passed to the AI Copilot."""

    question: str
    comparison_data: dict


@app.get("/")
def health_check():
    """Return a lightweight liveness response. Time/space: O(1)."""
    return {"status": "online", "service": "3D Smart Warehouse Route Optimizer API"}


@app.get("/api/warehouse/{warehouse_id}")
def get_warehouse_layout(warehouse_id: str = "WH-3D-01"):
    """Fetch the requested layout or return 404; worst-case scan is O(W)."""
    wh = warehouses_col.find_one({"warehouse_id": warehouse_id}, {"_id": 0})
    if not wh:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    return wh


@app.get("/api/products")
def get_products():
    """Return all catalog products as JSON; time and response space are O(P)."""
    return list(products_col.find({}, {"_id": 0}))


@app.get("/api/orders")
def get_sample_orders():
    """Return all saved orders as JSON; time and response space are O(O)."""
    return list(orders_col.find({}, {"_id": 0}))


@app.post("/api/optimize")
def optimize_picking_route(req: OptimizeRequest):
    """Validate inputs and compare baseline, Greedy NN, and 2-Opt route strategies.

    Time is O(k^2 ((V + E) log V + E*L)), plus 2-Opt refinement;
    response space is O(k^2 V). L is elevator scans per A* heuristic.
    """
    if not req.skus:
        raise HTTPException(status_code=400, detail="At least one SKU is required.")

    # Resolve the selected warehouse and only the catalog items requested.
    wh = warehouses_col.find_one({"warehouse_id": req.warehouse_id}, {"_id": 0})
    if not wh:
        raise HTTPException(status_code=404, detail="Warehouse not found.")

    items = list(products_col.find({"sku": {"$in": req.skus}}, {"_id": 0}))
    if not items:
        raise HTTPException(status_code=404, detail="No matching products found for given SKUs.")

    # MongoDB's $in result order is unspecified; restore the caller's SKU order
    # so the sequential baseline measures the submitted order.
    sku_map = {item["sku"]: item for item in items}
    ordered_items = [sku_map[s] for s in req.skus if s in sku_map]

    graph = WarehouseGraph3D(wh)
    optimizer = OrderRouteOptimizer(graph)

    # Compute one baseline and two A* alternatives for the same selected products.
    baseline_dijkstra = optimizer.optimize_order(
        ordered_items, path_algo="dijkstra", tsp_strategy="sequential"
    )
    astar_greedy = optimizer.optimize_order(
        ordered_items, path_algo="astar", tsp_strategy="greedy"
    )
    optimized_astar_2opt = optimizer.optimize_order(
        ordered_items, path_algo="astar", tsp_strategy="two_opt"
    )

    distance_saved = round(
        baseline_dijkstra["total_distance_cost"] - optimized_astar_2opt["total_distance_cost"],
        2,
    )
    improvement_pct = (
        round((distance_saved / baseline_dijkstra["total_distance_cost"]) * 100.0, 2)
        if baseline_dijkstra["total_distance_cost"] > 0
        else 0.0
    )

    # Keep the compact summary separate from each complete route trajectory.
    comparison_summary = {
        "baseline": {
            "algorithm": "Dijkstra + Sequential",
            "total_distance_cost": baseline_dijkstra["total_distance_cost"],
            "nodes_explored": baseline_dijkstra["nodes_explored"],
            "execution_time_ms": baseline_dijkstra["execution_time_ms"],
            "floor_transitions": baseline_dijkstra["floor_transitions"],
        },
        "optimized": {
            "algorithm": "3D A* + 2-Opt TSP",
            "total_distance_cost": optimized_astar_2opt["total_distance_cost"],
            "nodes_explored": optimized_astar_2opt["nodes_explored"],
            "execution_time_ms": optimized_astar_2opt["execution_time_ms"],
            "floor_transitions": optimized_astar_2opt["floor_transitions"],
        },
        "distance_saved": distance_saved,
        "improvement_pct": improvement_pct,
    }

    ai_insight = analyze_route_and_chat(comparison_summary)

    return {
        "summary": comparison_summary,
        "routes": {
            "dijkstra_sequential": baseline_dijkstra,
            "astar_greedy": astar_greedy,
            "astar_two_opt": optimized_astar_2opt,
        },
        "ai_insight": ai_insight,
    }


@app.post("/api/ai/parse-order")
def ai_parse_order(req: NaturalLanguageOrderRequest):
    """Load the catalog and return parsed SKUs plus a human-readable summary.

    Catalog retrieval/preparation is O(P); matching or LLM latency follows the parser.
    """
    catalog = list(products_col.find({}, {"_id": 0}))
    parsed = parse_natural_language_order(req.prompt, catalog)
    return parsed


@app.post("/api/ai/chat")
def ai_warehouse_chat(req: ChatRequest):
    """Answer using caller-supplied metrics; serializing M metric values is O(M).

    LLM inference is optional and handled by the assistant's deterministic fallback.
    """
    reply = analyze_route_and_chat(req.comparison_data, req.question)
    return {"reply": reply}


@app.get("/api/benchmark/{warehouse_id}")
def get_complexity_benchmark(warehouse_id: str = "WH-3D-01"):
    """Validate the warehouse, then benchmark increasing product counts.

    See run_complexity_benchmark for the sweep's time and space bounds.
    """
    wh = warehouses_col.find_one({"warehouse_id": warehouse_id}, {"_id": 0})
    if not wh:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    products = list(products_col.find({}, {"_id": 0}))
    return {"benchmarks": run_complexity_benchmark(wh, products)}