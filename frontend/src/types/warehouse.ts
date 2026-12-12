/** Integer grid coordinate shared by warehouse, product, and route data. */
export interface CoordObj {
  floor: number;
  row: number;
  col: number;
}

/** Warehouse layout returned by GET /api/warehouse/{warehouse_id}. */
export interface WarehouseLayout {
  warehouse_id: string;
  name: string;
  /** Number of vertical levels and the 2D grid dimensions on each level. */
  floors: number;
  rows: number;
  cols: number;
  /** Cost multiplier for changing floors through an elevator. */
  elevator_cost: number;
  packing_station: CoordObj;
  /** Elevator coordinates must align across connected floors. */
  elevators: CoordObj[];
  /** Blocked storage cells; route stops use adjacent aisle coordinates. */
  racks: CoordObj[];
}

/** Catalog entry returned by GET /api/products. */
export interface Product {
  sku: string;
  name: string;
  category: string;
  weight_kg: number;
  location: CoordObj;
}

/** A visit in the route response; coordinate fields depend on stop type. */
export interface OrderedStop {
  type: "PACKING_STATION" | "PICK_ITEM";
  sku: string;
  name: string;
  /** Packing station coordinate; present for the start/end stop. */
  coord?: number[];
  /** Original product rack and adjacent walkable pick coordinates. */
  rack_coord?: number[];
  access_coord?: number[];
}

/** One complete strategy result returned by POST /api/optimize. */
export interface RouteResult {
  pathfinding_algorithm: string;
  tsp_strategy: string;
  total_distance_cost: number;
  total_steps: number;
  floor_transitions: number;
  nodes_explored: number;
  execution_time_ms: number;
  ordered_stops: OrderedStop[];
  /** Ordered path cells, each encoded as [floor, row, column]. */
  trajectory_3d: number[][];
}

/** Top-level comparison response consumed by the dashboard and AI chat. */
export interface OptimizationResponse {
  summary: {
    baseline: {
      algorithm: string;
      total_distance_cost: number;
      nodes_explored: number;
      execution_time_ms: number;
      floor_transitions: number;
    };
    optimized: {
      algorithm: string;
      total_distance_cost: number;
      nodes_explored: number;
      execution_time_ms: number;
      floor_transitions: number;
    };
    distance_saved: number;
    improvement_pct: number;
  };
  routes: {
    dijkstra_sequential: RouteResult;
    astar_greedy: RouteResult;
    astar_two_opt: RouteResult;
  };
  ai_insight: string;
}

/** One K-sized row returned by GET /api/benchmark/{warehouse_id}. */
export interface BenchmarkPoint {
  input_size_k: number;
  dijkstra_seq_cost: number;
  astar_greedy_cost: number;
  astar_2opt_cost: number;
  dijkstra_nodes_explored: number;
  astar_nodes_explored: number;
  dijkstra_time_ms: number;
  astar_2opt_time_ms: number;
  improvement_pct: number;
}