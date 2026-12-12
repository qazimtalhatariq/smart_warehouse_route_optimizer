# Backend — Smart Warehouse Route Optimizer

The backend is a FastAPI service that reads warehouse and product data from MongoDB, computes multi-floor picking routes, and optionally uses Groq for natural-language order parsing and route analysis.

For the complete project overview, frontend setup, and deployment flow, see the [root README](../README.md).

## What it provides

- Warehouse, product, and sample-order endpoints backed by MongoDB.
- 3D warehouse graph construction with rack cells treated as blocked and elevators connecting matching coordinates across floors.
- Dijkstra and A* shortest-path search.
- Sequential, Greedy Nearest Neighbor, and 2-Opt picking-route strategies.
- Route-complexity benchmarks across increasing order sizes.
- Optional Groq-based order parsing and AI Copilot responses, with deterministic local fallbacks when Groq is not configured or available.

## Source layout

```text
backend/
├── .env.example
├── vercel.json            # Vercel Python Function build and route configuration
├── requirements.txt
├── main.py                 # FastAPI app, request models, CORS, and API routes
├── ai/
│   └── assistant.py        # Groq integration and deterministic fallbacks
├── core/
│   ├── benchmark.py        # Empirical route benchmarks
│   ├── grid.py             # Warehouse graph and 3D coordinates
│   ├── pathfinding.py      # Dijkstra and A*
│   └── routing.py          # Stop routing, Greedy NN, and 2-Opt
└── db/
    ├── mongo.py            # MongoDB client, collections, and indexes
    └── seed.py             # Demonstration warehouse and inventory data
```

## Requirements and local setup

Use Python 3.10 or newer and a MongoDB instance reachable from this machine.

From the repository root in PowerShell:

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Configure `backend/.env`, then start the API from the `backend/` directory:

```powershell
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

- Health check: `http://127.0.0.1:8000/`
- Interactive OpenAPI documentation: `http://127.0.0.1:8000/docs`

## Environment variables

| Variable | Required | Default / purpose |
| --- | --- | --- |
| `MONGO_URI` | Yes for database-backed routes | MongoDB connection string; defaults to `mongodb://localhost:27017`. |
| `DB_NAME` | No | MongoDB database name; defaults to `smart_warehouse_db`. |
| `GROQ_API_KEY` | No | Enables Groq order parsing and responses. If unset, deterministic fallbacks are used. |
| `ALLOWED_ORIGINS` | Recommended in deployment | Comma-separated frontend origins. The code defaults to `*`; set a specific origin list for deployment. |

Never put real credentials in `.env.example` or commit a real `.env` file.

## Seed the demonstration database

Run this once only when creating or intentionally replacing the demo data:

```powershell
python -m db.seed
```

**Warning:** `seed_database()` deletes all documents in the `warehouses`, `products`, and `orders` collections in the configured database before inserting the sample warehouse, products, and order. Do not run it against data you need to keep; back up the database first.

The seeded warehouse has two floors. When adapting it to more floors, update the warehouse dimensions, rack/product coordinates, and elevator coordinates so each connected floor has an elevator at the same row and column.

## API endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/` | API health response. |
| `GET` | `/api/warehouse/{warehouse_id}` | Retrieve a warehouse layout. |
| `GET` | `/api/products` | List catalog products. |
| `GET` | `/api/orders` | List sample orders. |
| `POST` | `/api/optimize` | Compare Dijkstra/sequential, A*/Greedy NN, and A*/2-Opt routes. |
| `POST` | `/api/ai/parse-order` | Resolve a natural-language prompt to product SKUs. |
| `POST` | `/api/ai/chat` | Analyze supplied route metrics or answer a warehouse question. |
| `GET` | `/api/benchmark/{warehouse_id}` | Run benchmarks for increasing product counts. |

Example request bodies:

```json
{
  "skus": ["SKU-101", "SKU-203"],
  "warehouse_id": "WH-3D-01"
}
```

```json
{
  "prompt": "Pick a mechanical keyboard and a 32GB RAM kit",
  "warehouse_id": "WH-3D-01"
}
```

```json
{
  "question": "How much distance did the optimized route save?",
  "comparison_data": {
    "baseline": {},
    "optimized": {}
  }
}
```

The full request and response schemas are available at `/docs`.

## Algorithms and complexity

Let `V` and `E` be the explored graph vertices and edges, `k` be the number of stops including the packing station, `L` be the number of elevator locations scanned by an A* heuristic, and `I` be the number of improving 2-Opt passes.

| Operation | Time complexity | Space complexity |
| --- | --- | --- |
| Dijkstra shortest path | `O((V + E) log V)` | `O(V + E)` |
| A* shortest path with current heuristic | `O((V + E) log V + E*L)` | `O(V + E)` |
| Greedy Nearest Neighbor | `O(k^2)` | `O(k)` |
| 2-Opt refinement | `O(I*k^3)` | `O(k)` extra, excluding cached routes |
| Pairwise route matrix | `O(k^2*S)`, where `S` is the chosen path-search cost | `O(k^2*V)` |

2-Opt is a local-search improvement; it does not guarantee a globally optimal TSP tour. Benchmark timings also include Python and database/runtime overhead.

## Deployment — Vercel

The [Vercel configuration](./vercel.json) builds `main.py` with Vercel's Python runtime and forwards incoming paths to the FastAPI application.

1. Import the repository into Vercel as a separate backend project.
2. Set the Vercel project's **Root Directory** to `backend`. This makes `vercel.json`, `requirements.txt`, `main.py`, and the `ai/`, `core/`, and `db/` packages available at the project root.
3. Use the **Other** framework preset if Vercel asks for one. The checked-in `vercel.json` configures the Python build and request routing; dependencies are declared in `requirements.txt`.
4. Add `MONGO_URI`, `DB_NAME`, and `ALLOWED_ORIGINS` in the Vercel project's **Environment Variables**. Set `ALLOWED_ORIGINS` to the frontend's deployed origin. Add preview origins explicitly if browser access from preview deployments is needed.
5. Add `GROQ_API_KEY` as an environment variable only when Groq features are wanted. Never commit real credentials.
6. Deploy, then check `/` for the health response and `/docs` for the interactive API documentation.
7. Seed the configured database once from a local environment with the backend dependencies installed: `python -m db.seed`.

**Important:** `seed_database()` deletes and replaces documents in the `warehouses`, `products`, and `orders` collections. Back up any data you need and only run it when replacing demo data is intended.

Vercel Functions are serverless and have plan-dependent execution-time and resource limits. Test `/api/benchmark/{warehouse_id}` against the expected catalog size and deployment plan; large workloads may exceed those limits. MongoDB Atlas must allow connections from the deployed backend. This API currently has no authentication or rate limiting, so add access controls before exposing sensitive data publicly. Configure `ALLOWED_ORIGINS` to the actual frontend URL rather than relying on the permissive `*` default.

## Verification

From the `backend/` directory:

```powershell
python -m compileall -q main.py core ai db
python -c "from fastapi.testclient import TestClient; import main; response = TestClient(main.app).get('/'); print(response.status_code, response.json())"
```
