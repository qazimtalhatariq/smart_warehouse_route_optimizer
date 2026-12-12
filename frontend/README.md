# Warehouse Optimizer Frontend

The Next.js dashboard for the AI-Powered Smart Warehouse Route Optimizer. It renders the warehouse and routes in Three.js and communicates with the FastAPI backend.

See the [root README](../README.md) for architecture, full local setup, environment variables, algorithm complexity, and deployment instructions.

## Run locally

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Set `NEXT_PUBLIC_API_URL` in `.env.local` to the backend base URL (default: `http://127.0.0.1:8000`). In production, set this Vercel environment variable to the separately deployed backend Vercel project's URL, without a trailing slash. Run `npm run build` to create a production build and `npm run lint` to check the source.
