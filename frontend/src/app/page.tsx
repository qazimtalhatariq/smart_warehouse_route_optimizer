"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  Sparkles,
  Play,
  Layers,
  Cpu,
  MessageSquare,
  Send,
  CheckCircle2,
  TrendingDown,
  Activity,
} from "lucide-react";
import {
  WarehouseLayout,
  Product,
  OptimizationResponse,
  BenchmarkPoint,
} from "@/types/warehouse";
import ComplexityCharts from "@/components/ComplexityCharts";

const Warehouse3DCanvas = dynamic(
  () => import("@/components/Warehouse3DCanvas"),
  { ssr: false }
);

// NEXT_PUBLIC_ variables are embedded at build time for browser-side requests.
const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

type MetricCardProps = {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClassName: string;
  value: React.ReactNode;
  detail: React.ReactNode;
  detailClassName?: string;
};

/**
 * Reusable shell for one route-comparison KPI.
 * Rendering takes O(1) time and space.
 */
function MetricCard({
  label,
  icon: Icon,
  iconClassName,
  value,
  detail,
  detailClassName = "text-xs text-slate-400 mt-1",
}: MetricCardProps) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>{label}</span>
        <Icon className={`w-4 h-4 ${iconClassName}`} />
      </div>
      <div className="text-2xl font-bold text-white mt-1">{value}</div>
      <div className={detailClassName}>{detail}</div>
    </div>
  );
}

/**
 * Load warehouse data, coordinate route/AI requests, and render the dashboard.
 * Rendering time is O(P*S + B + H + K): products, selections, benchmarks,
 * chat messages, and ordered route stops respectively.
 */
export default function WarehouseDashboard() {
  const [warehouse, setWarehouse] = useState<WarehouseLayout | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedSkus, setSelectedSkus] = useState<string[]>([
    "SKU-101",
    "SKU-103",
    "SKU-201",
    "SKU-203",
    "SKU-204",
  ]);
  const [activeStrategy, setActiveStrategy] = useState<
    "astar_two_opt" | "astar_greedy" | "dijkstra_sequential"
  >("astar_two_opt");

  const [nlPrompt, setNlPrompt] = useState("");
  const [nlStatus, setNlStatus] = useState("");
  const [parsingOrder, setParsingOrder] = useState(false);

  const [optResult, setOptResult] = useState<OptimizationResponse | null>(null);
  const [benchmarks, setBenchmarks] = useState<BenchmarkPoint[]>([]);
  const [loadingOpt, setLoadingOpt] = useState(false);

  const [chatInput, setChatInput] = useState("");
  const [chatHistory, setChatHistory] = useState<
    { role: "user" | "ai"; text: string }[]
  >([]);
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    // Fetch independent resources together so the dashboard has one initial load.
    async function initData() {
      // Local mapping/storage is O(P + B); the three network requests run concurrently.
      try {
        const [whRes, prodRes, benchRes] = await Promise.all([
          fetch(`${API_BASE}/api/warehouse/WH-3D-01`),
          fetch(`${API_BASE}/api/products`),
          fetch(`${API_BASE}/api/benchmark/WH-3D-01`),
        ]);
        const whData = await whRes.json();
        const prodData = await prodRes.json();
        const benchData = await benchRes.json();

        setWarehouse(whData);
        setProducts(prodData);
        setBenchmarks(benchData.benchmarks || []);
      } catch (err) {
        console.error("Failed to fetch initial warehouse data:", err);
      }
    }
    initData();
  }, []);

  useEffect(() => {
    // Compute the default route once the warehouse data is available.
    if (warehouse && selectedSkus.length > 0) {
      runOptimization(selectedSkus);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouse]);

  async function runOptimization(skusToOptimize = selectedSkus) {
    // Payload preparation is O(K); the backend computes the route comparisons.
    // Keep API work in one handler so button clicks and parsed orders share behavior.
    if (skusToOptimize.length === 0) return;
    setLoadingOpt(true);
    try {
      const res = await fetch(`${API_BASE}/api/optimize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skus: skusToOptimize, warehouse_id: "WH-3D-01" }),
      });
      const data: OptimizationResponse = await res.json();
      setOptResult(data);
    } catch (err) {
      console.error("Optimization failed:", err);
    } finally {
      setLoadingOpt(false);
    }
  }

  async function handleParseNaturalOrder(e: React.FormEvent) {
    // Parse the prompt, replace the selection with returned SKUs, then optimize them.
    // Prompt serialization is O(T), excluding network and backend processing.
    e.preventDefault();
    if (!nlPrompt.trim()) return;
    setParsingOrder(true);
    setNlStatus("AI parsing order items...");
    try {
      const res = await fetch(`${API_BASE}/api/ai/parse-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: nlPrompt, warehouse_id: "WH-3D-01" }),
      });
      const data = await res.json();
      if (data.skus && data.skus.length > 0) {
        setSelectedSkus(data.skus);
        setNlStatus(data.summary);
        await runOptimization(data.skus);
      } else {
        setNlStatus(data.summary || "No matching items detected.");
      }
    } catch {
      setNlStatus("Failed to connect to AI parser.");
    } finally {
      setParsingOrder(false);
    }
  }

  async function handleSendChat(e: React.FormEvent) {
    // Add the user's message immediately, then append either the AI reply or fallback.
    // Copying the current conversation into state takes O(H) time.
    e.preventDefault();
    if (!chatInput.trim() || !optResult) return;
    const userMsg = chatInput.trim();
    setChatInput("");
    setChatHistory((prev) => [...prev, { role: "user", text: userMsg }]);
    setChatLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: userMsg,
          comparison_data: optResult.summary,
        }),
      });
      const data = await res.json();
      setChatHistory((prev) => [...prev, { role: "ai", text: data.reply }]);
    } catch {
      setChatHistory((prev) => [
        ...prev,
        { role: "ai", text: "Unable to reach AI Copilot right now." },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  function toggleSku(sku: string) {
    // Return a new selection array so React detects the state change (O(S)).
    setSelectedSkus((prev) =>
      prev.includes(sku) ? prev.filter((s) => s !== sku) : [...prev, sku]
    );
  }

  const activeRoute = optResult ? optResult.routes[activeStrategy] : null;
  const routeColor =
    activeStrategy === "astar_two_opt"
      ? "#10b981"
      : activeStrategy === "astar_greedy"
      ? "#06b6d4"
      : "#f43f5e";

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-2 text-cyan-400 text-xs font-semibold uppercase tracking-widest mb-1">
              <Layers className="w-4 h-4" /> Analysis of Algorithms • 3D Graph & TSP Engine
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
              AI-Powered Smart Warehouse Route Optimizer
            </h1>
          </div>
          <div className="flex items-center gap-3 text-xs bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-xl">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>
              Hub: <strong className="text-white">{warehouse?.name || "Loading..."}</strong> (
              {warehouse?.floors || 2} Floors)
            </span>
          </div>
        </header>

        {/* Natural Language AI Order Bar */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 md:p-5">
          <form onSubmit={handleParseNaturalOrder} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Sparkles className="w-4 h-4 text-amber-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={nlPrompt}
                onChange={(e) => setNlPrompt(e.target.value)}
                placeholder='Natural Language Order (e.g., "Mujhe mechanical keyboard, RTX GPU, 4K monitor aur NVMe SSD pick karna hai")'
                className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <button
              type="submit"
              disabled={parsingOrder}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 font-semibold text-sm hover:opacity-95 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {parsingOrder ? "Parsing..." : "AI Parse & Optimize"}
            </button>
          </form>
          {nlStatus && (
            <p className="mt-2.5 text-xs text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> {nlStatus}
            </p>
          )}
        </section>

        {/* Main Grid: Product Catalog + 3D Viewport */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Panel: Multi-Floor Inventory Selector */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-white uppercase tracking-wider">
                  Select Order SKUs ({selectedSkus.length})
                </h2>
                <button
                  onClick={() => setSelectedSkus(products.map((p) => p.sku))}
                  className="text-xs text-cyan-400 hover:underline cursor-pointer"
                >
                  Select All
                </button>
              </div>
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {products.map((prod) => {
                  const active = selectedSkus.includes(prod.sku);
                  return (
                    <div
                      key={prod.sku}
                      onClick={() => toggleSku(prod.sku)}
                      className={`p-3 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                        active
                          ? "border-cyan-500/70 bg-cyan-950/30"
                          : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-cyan-300">
                            {prod.sku}
                          </span>
                          <span className="text-sm font-medium text-white">
                            {prod.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Floor {prod.location.floor} • Rack ({prod.location.row},{" "}
                          {prod.location.col}) • {prod.weight_kg} kg
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => {}}
                        className="accent-cyan-400 w-4 h-4 pointer-events-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => runOptimization()}
              disabled={loadingOpt || selectedSkus.length === 0}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-4 h-4 fill-current" />
              {loadingOpt ? "Computing 3D Routes..." : "Run 3D Route Optimization"}
            </button>
          </div>

          {/* Right Panel: Interactive 3D Warehouse & Strategy Switcher */}
          <div className="lg:col-span-8 space-y-4">
            {/* Algorithm Strategy Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/70 p-2.5 rounded-2xl border border-slate-800">
              <div className="flex flex-wrap gap-2">
                {/* Strategy metadata keeps labels and selected colors consistent. */}
                {[
                  {
                    id: "astar_two_opt" as const,
                    label: "3D A* + 2-Opt TSP (Optimal)",
                    activeClass: "bg-emerald-500 text-slate-950",
                  },
                  {
                    id: "astar_greedy" as const,
                    label: "3D A* + Greedy NN",
                    activeClass: "bg-cyan-500 text-slate-950",
                  },
                  {
                    id: "dijkstra_sequential" as const,
                    label: "Dijkstra + Sequential (Baseline)",
                    activeClass: "bg-rose-500 text-white",
                  },
                ].map((strategy) => (
                  <button
                    key={strategy.id}
                    onClick={() => setActiveStrategy(strategy.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      activeStrategy === strategy.id
                        ? strategy.activeClass
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {strategy.label}
                  </button>
                ))}
              </div>

              {activeRoute && (
                <div className="text-xs text-slate-300 px-2">
                  Cost: <strong className="text-white">{activeRoute.total_distance_cost}</strong> •
                  Nodes: <strong className="text-white">{activeRoute.nodes_explored}</strong> •
                  Time: <strong className="text-white">{activeRoute.execution_time_ms} ms</strong>
                </div>
              )}
            </div>

            {warehouse && (
              <Warehouse3DCanvas
                warehouse={warehouse}
                products={products}
                selectedSkus={selectedSkus}
                trajectory={activeRoute?.trajectory_3d || []}
                routeColor={routeColor}
              />
            )}
          </div>
        </div>

        {/* KPI Comparison Cards */}
        {optResult && (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Map the shared KPI layout over the current route summary. */}
            {[
              {
                key: "distance",
                label: "Optimized 3D Distance",
                icon: TrendingDown,
                iconClassName: "text-emerald-400",
                value: (
                  <>
                    {optResult.summary.optimized.total_distance_cost}{" "}
                    <span className="text-xs font-normal text-slate-400">
                      (vs {optResult.summary.baseline.total_distance_cost})
                    </span>
                  </>
                ),
                detail: `Saved ${optResult.summary.distance_saved} units (${optResult.summary.improvement_pct}%)`,
                detailClassName: "text-xs text-emerald-400 mt-1 font-medium",
              },
              {
                key: "nodes",
                label: "Search Space Pruned",
                icon: Cpu,
                iconClassName: "text-cyan-400",
                value: (
                  <>
                    {optResult.summary.optimized.nodes_explored}{" "}
                    <span className="text-xs font-normal text-slate-400">nodes</span>
                  </>
                ),
                detail: `vs ${optResult.summary.baseline.nodes_explored} nodes in Dijkstra`,
                detailClassName: "text-xs text-cyan-400 mt-1 font-medium",
              },
              {
                key: "runtime",
                label: "Execution Runtime",
                icon: Activity,
                iconClassName: "text-amber-400",
                value: `${optResult.summary.optimized.execution_time_ms} ms`,
                detail: `Baseline: ${optResult.summary.baseline.execution_time_ms} ms`,
              },
              {
                key: "transitions",
                label: "Elevator Floor Transitions",
                icon: Layers,
                iconClassName: "text-purple-400",
                value: optResult.summary.optimized.floor_transitions,
                detail: "Batched multi-floor pick sequence",
              },
            ].map(({ key, ...metric }) => (
              <MetricCard key={key} {...metric} />
            ))}
          </section>
        )}

        {/* Pick Sequence & AI Logistics Copilot */}
        {optResult && activeRoute && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Ordered Pick Sequence */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-3">
                Optimized Pick Sequence ({activeRoute.tsp_strategy})
              </h3>
              <ol className="space-y-2 text-xs">
                {activeRoute.ordered_stops.map((stop, idx) => (
                  <li
                    key={`${stop.sku}-${idx}`}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold flex items-center justify-center">
                        {idx}
                      </span>
                      <div>
                        <div className="font-semibold text-white">{stop.name}</div>
                        <div className="text-slate-400">{stop.sku}</div>
                      </div>
                    </div>
                    <span className="font-mono text-slate-300">
                      F{(stop.rack_coord || stop.coord)?.[0]} (
                      {(stop.rack_coord || stop.coord)?.[1]},
                      {(stop.rack_coord || stop.coord)?.[2]})
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            {/* AI Analyst & Interactive Chat */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-400 mb-2">
                  <MessageSquare className="w-4 h-4" /> AI Algorithmic & Logistics Insight
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                  {optResult.ai_insight}
                </div>

                {chatHistory.length > 0 && (
                  <div className="mt-3 space-y-2 max-h-40 overflow-y-auto pr-1">
                    {chatHistory.map((msg, i) => (
                      <div
                        key={i}
                        className={`p-2.5 rounded-xl text-xs ${
                          msg.role === "user"
                            ? "bg-cyan-950/50 border border-cyan-800/50 text-cyan-100 ml-8"
                            : "bg-slate-800/70 text-slate-200 mr-8 whitespace-pre-line"
                        }`}
                      >
                        <strong>{msg.role === "user" ? "You: " : "AI Copilot: "}</strong>
                        {msg.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form onSubmit={handleSendChat} className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask AI about time complexity, elevator cost, or route..."
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="submit"
                  disabled={chatLoading}
                  className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {chatLoading ? "..." : "Ask"}
                </button>
              </form>
            </div>
          </section>
        )}

        {/* Asymptotic & Empirical Complexity Charts */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-white uppercase tracking-wider">
            Empirical Complexity & Scalability Benchmarks (Input Size K)
          </h2>
          <ComplexityCharts data={benchmarks} />
        </section>
      </div>
    </main>
  );
}