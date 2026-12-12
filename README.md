# AI-Powered Smart Warehouse Route Optimizer

![AI-Powered Smart Warehouse Route Optimizer project image](frontend/public/image1.png)
![AI-Powered Smart Warehouse Route Optimizer project image](frontend/public/image2.png)
![AI-Powered Smart Warehouse Route Optimizer project image](frontend/public/image3.png)

A full-stack demonstration of multi-floor warehouse picking optimization. The app combines a FastAPI service, MongoDB inventory, graph-search and TSP heuristics, a Next.js dashboard, Three.js warehouse visualization, and optional Groq-powered order parsing and chat.

## Features

- Interactive multi-floor 3D warehouse and animated route visualization.
- Dijkstra and 3D A* pathfinding, with an elevator-aware heuristic.
- Sequential baseline, Greedy Nearest Neighbor, and 2-Opt order routing.
- Empirical complexity benchmarks comparing route cost and explored nodes.
- MongoDB-backed warehouse, product, and sample order data.
- Natural-language SKU parsing and route analysis with Groq; deterministic parsing and analysis remain available when Groq is not configured or unavailable.
- AI Copilot chat using current route comparison metrics.

## Architecture

```text
Browser
  └── Next.js + TypeScript + Tailwind CSS + Three.js
        └── REST requests to FastAPI
              ├── Warehouse graph, Dijkstra/A*, Greedy NN, and 2-Opt
              ├── MongoDB Atlas (warehouses, products, orders)
              └── Optional Groq LLM (order parsing and analysis)
```

The frontend is in `frontend/`; the backend application and algorithm modules are in `backend/`. API routes and JSON response shapes are unchanged by this deployment setup.

Backend-specific setup, endpoints, algorithms, and deployment notes are in [backend/README.md](./backend/README.md).

## Algorithmic complexity

Let `V` and `E` be the vertices and edges explored in the warehouse graph, `k` be the number of route stops (including the packing station), `L` be the elevator locations considered by an A* heuristic, and `I` be the number of improving 2-Opt passes.

| Operation | Time complexity | Extra/retained space |
| --- | --- | --- |
| Walkability / grid coordinate conversion | `O(1)` | `O(1)` |
| Dijkstra shortest path (binary min-heap) | `O((V + E) log V)` | `O(V + E)` |
| A* shortest path | `O((V + E) log V + E*L)` with the current elevator-scanning heuristic | `O(V + E)` |
| Greedy Nearest Neighbor tour | `O(k^2)` | `O(k)` |
| 2-Opt refinement | `O(I*k^3)`; each improving pass scans `O(k^2)` candidates and scores each in `O(k)` | `O(k)` temporary, excluding the distance matrix |
| Build all pairwise stop routes | `O(k^2*S)`, where `S` is the chosen shortest-path cost | `O(k^2*V)` for retained pair paths |
| Full route optimization | `O(k^2*S + I*k^3)` | `O(k^2*V)` |
| Benchmark sweep | `O(B*K^2*S + sum(I_k*k^3))`, for `B` sizes and maximum order size `K` | `O(B)` results plus route workspace |
| Deterministic catalog parser | `O(P*T*A)` for `P` products, prompt length `T`, and up to `A` aliases per product | `O(P)` worst case |

These are algorithmic bounds; measured runtime also includes Python, database, network, and optional LLM latency. `2-Opt` is a local-search improvement, not a guarantee of a globally optimal TSP tour.

## Repository structure

See [folder_structure.md](./folder_structure.md) for the maintained source tree.

## Configuration

Copy the example files and provide your own values:

- Backend: `backend/.env.example` → `backend/.env`
- Frontend: `frontend/.env.example` → `frontend/.env.local`

| Variable | Used by | Purpose |
| --- | --- | --- |
| `MONGO_URI` | Backend | MongoDB connection string; defaults to local MongoDB. |
| `DB_NAME` | Backend | Database name; defaults to `smart_warehouse_db`. |
| `GROQ_API_KEY` | Backend | Optional Groq key; omit it to use deterministic fallbacks. |
| `ALLOWED_ORIGINS` | Backend | Comma-separated browser origins; defaults to `*`. |
| `NEXT_PUBLIC_API_URL` | Frontend | Backend base URL; defaults to `http://127.0.0.1:8000`. Do not add a trailing slash. |

Never commit `.env` or `.env.local`; only the example files belong in source control.

## Local development

Requirements: Python 3.10+ and Node.js/npm. MongoDB must be reachable for API-backed data.

### Backend

From the repository root in PowerShell:

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Set `MONGO_URI` in `backend/.env`. Seed the demonstration warehouse once, then start the API:

```powershell
python -m db.seed
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The health endpoint is `http://127.0.0.1:8000/`; interactive API documentation is available at `/docs`.

### Frontend

Open a second PowerShell terminal from the repository root:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Visit `http://localhost:3000`. To verify a production build:

```powershell
npm run build
```

## Deployment

### Backend — Hugging Face Spaces

The backend is containerized by [backend/Dockerfile](./backend/Dockerfile) and listens on port `7860`.

1. Create a Hugging Face Space and select **Docker** as its SDK.
2. The Dockerfile expects `requirements.txt`, `main.py`, and the backend package folders at the build-context root. Put the contents of `backend/` at the root of the Space repository; do not nest them in another `backend/` directory.
3. Configure `MONGO_URI`, `DB_NAME`, and `ALLOWED_ORIGINS` under the Space **Settings → Variables and secrets**. Set `ALLOWED_ORIGINS` to the deployed frontend origin(s), comma-separated.
4. Add `GROQ_API_KEY` as a secret only if Groq features are wanted. Keep all credentials out of repository files.
5. Set the Space app port to `7860` if prompted. The included Dockerfile exposes and starts Uvicorn on that port.
6. Seed the configured MongoDB database once from an environment with the backend dependencies installed by running `python -m db.seed`. The seed script deletes and replaces the demo warehouse, products, and orders, so do not run it against data you need to keep.

### Frontend — Vercel

1. Import the repository and set the Vercel project root directory to `frontend`.
2. Add `NEXT_PUBLIC_API_URL` with the deployed backend base URL, without a trailing slash.
3. Deploy using the existing Next.js build configuration.
4. Add the deployed frontend origin to the Hugging Face Space's `ALLOWED_ORIGINS` variable and restart the Space if needed.

For Atlas, grant network access only to the backend host's required egress addresses where available, and use a least-privilege database user. Do not expose server credentials as `NEXT_PUBLIC_*` variables.

## Verification commands

```powershell
# Backend import/startup check (from backend/)
python -c "import main; print(main.app.title)"

# Frontend production build (from frontend/)
npm run build
```

## License

No license is currently included. Add a license before redistributing this project if required.
