# Repository Structure

```text
AI_Powered_Smart_Warehouse_Route_Optimizer/
├── .gitignore
├── README.md
├── folder_structure.md
├── backend/
│   ├── README.md
│   ├── .env.example
│   ├── .dockerignore                   # Excludes local secrets and build artifacts
│   ├── Dockerfile                      # Hugging Face Spaces backend container
│   ├── Procfile
│   ├── requirements.txt
│   ├── main.py                         # FastAPI routes and CORS configuration
│   ├── ai/
│   │   ├── __init__.py
│   │   └── assistant.py                # Groq parser and deterministic fallbacks
│   ├── core/
│   │   ├── __init__.py
│   │   ├── benchmark.py                # Empirical algorithm benchmarks
│   │   ├── grid.py                     # 3D graph and warehouse geometry
│   │   ├── pathfinding.py              # Dijkstra and A*
│   │   └── routing.py                  # Stop routing, Greedy NN, and 2-Opt
│   └── db/
│       ├── __init__.py
│       ├── mongo.py                    # MongoDB connection and collections
│       └── seed.py                     # Demonstration warehouse and inventory
└── frontend/
    ├── .env.example
    ├── .gitignore
    ├── README.md
    ├── package.json
    ├── package-lock.json
    ├── next.config.ts
    ├── eslint.config.mjs
    ├── tsconfig.json
    ├── public/                         # Static assets
    └── src/
        ├── app/
        │   ├── globals.css             # Existing Tailwind styles
        │   ├── layout.tsx              # Next.js root layout
        │   └── page.tsx                # Warehouse dashboard
        ├── components/
        │   ├── ComplexityCharts.tsx    # Benchmark charts
        │   └── Warehouse3DCanvas.tsx   # Three.js warehouse scene
        └── types/
            └── warehouse.ts            # API and UI data types
```

Local-only `.env` files, Python virtual environments, `node_modules/`, and Next.js build output are intentionally excluded from source control.