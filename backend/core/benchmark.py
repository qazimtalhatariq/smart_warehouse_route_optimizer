from typing import List
from core.grid import WarehouseGraph3D
from core.routing import OrderRouteOptimizer


def run_complexity_benchmark(warehouse_doc: dict, all_products: List[dict]) -> List[dict]:
    """
    Measures execution time (ms), nodes explored, and total route cost across
    increasing order sizes K = 2, 4, 6, ..., len(all_products).

    B is the number of tested sizes, K is the largest order, S is the selected
    shortest-path cost, and I_k is the number of 2-Opt improving passes at size k.
    Time is O(B*K^2*S + sum(I_k*k^3)); results use O(B) space, excluding each
    optimizer's pairwise-route workspace.
    """
    graph = WarehouseGraph3D(warehouse_doc)
    optimizer = OrderRouteOptimizer(graph)

    # Test every second order size and always include the final catalog size.
    max_k = len(all_products)
    step_sizes = [k for k in range(2, max_k + 1, 2)]
    if max_k not in step_sizes and max_k > 0:
        step_sizes.append(max_k)

    results: List[dict] = []

    for k in step_sizes:
        # Keep the first k products as a progressively larger benchmark workload.
        subset = all_products[:k]

        # Compare the baseline against both A* tour strategies for each same subset.
        dijkstra_seq = optimizer.optimize_order(subset, path_algo="dijkstra", tsp_strategy="sequential")
        astar_greedy = optimizer.optimize_order(subset, path_algo="astar", tsp_strategy="greedy")
        astar_two_opt = optimizer.optimize_order(subset, path_algo="astar", tsp_strategy="two_opt")

        # Report route-cost improvement against the Dijkstra/sequential baseline.
        cost_saved = round(dijkstra_seq["total_distance_cost"] - astar_two_opt["total_distance_cost"], 2)
        improvement_pct = (
            round((cost_saved / dijkstra_seq["total_distance_cost"]) * 100.0, 2)
            if dijkstra_seq["total_distance_cost"] > 0
            else 0.0
        )

        results.append(
            {
                "input_size_k": k,
                "dijkstra_seq_cost": dijkstra_seq["total_distance_cost"],
                "astar_greedy_cost": astar_greedy["total_distance_cost"],
                "astar_2opt_cost": astar_two_opt["total_distance_cost"],
                "dijkstra_nodes_explored": dijkstra_seq["nodes_explored"],
                "astar_nodes_explored": astar_two_opt["nodes_explored"],
                "dijkstra_time_ms": dijkstra_seq["execution_time_ms"],
                "astar_2opt_time_ms": astar_two_opt["execution_time_ms"],
                "improvement_pct": improvement_pct,
            }
        )

    return results