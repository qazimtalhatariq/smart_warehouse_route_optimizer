"use client";

import React from "react";
import { BenchmarkPoint } from "@/types/warehouse";

/** Values and Tailwind classes for one line in a comparison chart. */
type ChartSeries = {
  label: string;
  legendClass: string;
  swatchClass: string;
  barClass: string;
  value: (point: BenchmarkPoint) => number;
};

/** Shared inputs keep the two chart panels on the same rendering path. */
type ComparisonChartProps = {
  id: string;
  title: string;
  description: string;
  data: BenchmarkPoint[];
  series: ChartSeries[];
  maxValue: number;
  summary: (point: BenchmarkPoint) => React.ReactNode;
};

/**
 * Render one comparison panel and its paired bars.
 * Time/space: O(B*S), for B benchmark points and S displayed series.
 */
function ComparisonChart({
  id,
  title,
  description,
  data,
  series,
  maxValue,
  summary,
}: ComparisonChartProps) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          <p className="text-xs text-slate-400">{description}</p>
        </div>
        <div className="flex gap-3 text-[11px]">
          {series.map((item) => (
            <span
              key={`${id}-${item.label}`}
              className={`flex items-center gap-1 ${item.legendClass}`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-sm inline-block ${item.swatchClass}`}
              />{" "}
              {item.label}
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-3.5">
        {data.map((point) => (
          <div key={`${id}-${point.input_size_k}`} className="space-y-1">
            <div className="flex justify-between text-xs text-slate-300">
              <span className="font-mono font-semibold text-cyan-300">
                K = {point.input_size_k} items
              </span>
              <span className="text-slate-400">{summary(point)}</span>
            </div>
            {series.map((item) => {
              const percentage = Math.round((item.value(point) / maxValue) * 100);
              return (
                <div
                  key={`${id}-${point.input_size_k}-${item.label}`}
                  className="w-full bg-slate-800/80 h-2.5 rounded-full overflow-hidden"
                >
                  <div
                    className={`${item.barClass} h-full rounded-full transition-all duration-500`}
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Draw node-exploration and route-cost comparisons from backend benchmark data.
 * Time/space: O(B*S), where B is benchmark points and S is the fixed series count.
 */
export default function ComplexityCharts({ data }: { data: BenchmarkPoint[] }) {
  if (!data || data.length === 0) return null;

  // Keep the baseline as the scale reference so each bar matches the original chart.
  const maxNodes = Math.max(
    ...data.map((point) => point.dijkstra_nodes_explored),
    1
  );
  const maxCost = Math.max(...data.map((point) => point.dijkstra_seq_cost), 1);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Each panel supplies its own labels, values, and colors to the shared renderer. */}
      <ComparisonChart
        id="nodes"
        title="Search Space Pruning: Nodes Explored vs. Order Size (K)"
        description="3D A* (Manhattan + Elevator Heuristic) vs. Uninformed Dijkstra"
        data={data}
        maxValue={maxNodes}
        series={[
          {
            label: "Dijkstra",
            legendClass: "text-rose-400",
            swatchClass: "bg-rose-500",
            barClass: "bg-rose-500/85",
            value: (point) => point.dijkstra_nodes_explored,
          },
          {
            label: "3D A*",
            legendClass: "text-emerald-400",
            swatchClass: "bg-emerald-500",
            barClass: "bg-emerald-500",
            value: (point) => point.astar_nodes_explored,
          },
        ]}
        summary={(point) => (
          <>
            {point.dijkstra_nodes_explored} →{" "}
            <strong className="text-emerald-400">
              {point.astar_nodes_explored} nodes
            </strong>
          </>
        )}
      />
      <ComparisonChart
        id="cost"
        title="Multi-Stop TSP Cost Reduction vs. Order Size (K)"
        description="Sequential Pick Order vs. Nearest Neighbor + 2-Opt Refinement"
        data={data}
        maxValue={maxCost}
        series={[
          {
            label: "Sequential",
            legendClass: "text-amber-400",
            swatchClass: "bg-amber-500",
            barClass: "bg-amber-500/85",
            value: (point) => point.dijkstra_seq_cost,
          },
          {
            label: "A* + 2-Opt",
            legendClass: "text-cyan-400",
            swatchClass: "bg-cyan-500",
            barClass: "bg-cyan-500",
            value: (point) => point.astar_2opt_cost,
          },
        ]}
        summary={(point) => (
          <>
            {point.dijkstra_seq_cost} →{" "}
            <strong className="text-cyan-400">{point.astar_2opt_cost} units</strong>{" "}
            <span className="text-emerald-400 font-medium">
              (-{point.improvement_pct}%)
            </span>
          </>
        )}
      />
    </div>
  );
}
