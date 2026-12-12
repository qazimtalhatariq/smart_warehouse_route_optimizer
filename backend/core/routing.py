import time
from typing import Dict, List, Tuple
from core.grid import Coord3D, WarehouseGraph3D
from core.pathfinding import shortest_path_3d


class OrderRouteOptimizer:
    def __init__(self, graph: WarehouseGraph3D):
        """Keep the graph used to compute order routes; O(1) time and space."""
        self.graph = graph

    def _build_distance_matrix(
        self, stops: List[Coord3D], path_algo: str
    ) -> Tuple[Dict[Tuple[int, int], dict], int]:
        """Cache shortest paths for all stop pairs; O(k^2 * S) time and O(k^2 * V) space.

        S is the selected pathfinder's graph-search cost and k is the number of stops.
        Self-pairs get a zero-cost route; all other pairs use the selected pathfinder.
        """
        pair_routes: Dict[Tuple[int, int], dict] = {}
        total_explored = 0

        # Cache every directed stop pair so TSP scoring never repeats pathfinding.
        n = len(stops)
        for i in range(n):
            for j in range(n):
                if i == j:
                    pair_routes[(i, j)] = {
                        "path": [stops[i]],
                        "cost": 0.0,
                        "nodes_explored": 0,
                    }
                else:
                    res = shortest_path_3d(
                        self.graph, stops[i], stops[j], algorithm=path_algo
                    )
                    pair_routes[(i, j)] = res
                    total_explored += res["nodes_explored"]

        return pair_routes, total_explored

    def _tour_cost(self, tour: List[int], pair_routes: Dict[Tuple[int, int], dict]) -> float:
        """Sum tour legs in O(k) time and O(1) extra space."""
        # A tour is a sequence of stop indices; each adjacent pair identifies one cached leg.
        cost = 0.0
        for idx in range(len(tour) - 1):
            cost += pair_routes[(tour[idx], tour[idx + 1])]["cost"]
        return round(cost, 2)

    def _nearest_neighbor_tour(
        self, n_stops: int, pair_routes: Dict[Tuple[int, int], dict]
    ) -> List[int]:
        """Start at stop 0 and repeatedly select the cheapest unvisited stop.

        Time: O(k^2); extra space: O(k). Stop 0 is the packing station.
        """
        unvisited = set(range(1, n_stops))
        tour = [0]
        curr = 0

        while unvisited:
            nxt = min(unvisited, key=lambda node: pair_routes[(curr, node)]["cost"])
            tour.append(nxt)
            unvisited.remove(nxt)
            curr = nxt

        tour.append(0)
        return tour

    def _two_opt_refine(
        self, initial_tour: List[int], pair_routes: Dict[Tuple[int, int], dict]
    ) -> List[int]:
        """Reverse internal tour segments while keeping the packing station fixed.

        Accept a reversal only when its recomputed total cost is lower.
        Time: O(I*k^3); extra space: O(k).

        I is the number of improving passes; each O(k^2) candidate scan sums O(k) legs.
        """
        best_tour = initial_tour[:]
        best_cost = self._tour_cost(best_tour, pair_routes)
        improved = True

        while improved:
            improved = False
            for i in range(1, len(best_tour) - 2):
                for j in range(i + 1, len(best_tour) - 1):
                    candidate = best_tour[:i] + best_tour[i : j + 1][::-1] + best_tour[j + 1 :]
                    candidate_cost = self._tour_cost(candidate, pair_routes)
                    if candidate_cost < best_cost:
                        best_tour = candidate
                        best_cost = candidate_cost
                        improved = True

        return best_tour

    def optimize_order(
        self,
        items: List[dict],
        path_algo: str = "astar",
        tsp_strategy: str = "two_opt",
    ) -> dict:
        """Map items to aisle stops, choose a tour, and join its leg paths.

        Time: O(k^2*S + I*k^3); space: O(k^2*V) for cached pairwise paths.
        """
        t_start = time.perf_counter()

        # The packing station is both the starting point and the return destination.
        stops: List[Coord3D] = [self.graph.packing_station]
        stop_metadata: List[dict] = [
            {
                "type": "PACKING_STATION",
                "sku": "START_END",
                "name": "Packing Station",
                "coord": list(self.graph.packing_station),
            }
        ]

        for item in items:
            loc = item["location"]
            rack_coord: Coord3D = (loc["floor"], loc["row"], loc["col"])
            # Pick from the nearest walkable aisle cell, not from inside the rack.
            access_coord = self.graph.get_pick_access_point(rack_coord)
            stops.append(access_coord)
            stop_metadata.append(
                {
                    "type": "PICK_ITEM",
                    "sku": item["sku"],
                    "name": item["name"],
                    "rack_coord": list(rack_coord),
                    "access_coord": list(access_coord),
                }
            )

        pair_routes, total_explored = self._build_distance_matrix(stops, path_algo)

        # All strategies share the same distance matrix; only their stop order differs.
        if tsp_strategy == "sequential":
            tour = list(range(len(stops))) + [0]
        elif tsp_strategy == "greedy":
            tour = self._nearest_neighbor_tour(len(stops), pair_routes)
        else:
            nn_tour = self._nearest_neighbor_tour(len(stops), pair_routes)
            tour = self._two_opt_refine(nn_tour, pair_routes)

        full_trajectory: List[List[int]] = []
        ordered_stops: List[dict] = []
        floor_transitions = 0

        for idx in range(len(tour)):
            stop_idx = tour[idx]
            ordered_stops.append(stop_metadata[stop_idx])
            if idx < len(tour) - 1:
                leg_path = pair_routes[(tour[idx], tour[idx + 1])]["path"]
                for step_i, coord in enumerate(leg_path):
                    # Adjacent legs share an endpoint; append it only once.
                    if idx > 0 and step_i == 0:
                        continue
                    # The floor coordinate changes only when the route uses an elevator.
                    if full_trajectory and full_trajectory[-1][0] != coord[0]:
                        floor_transitions += 1
                    full_trajectory.append(list(coord))

        total_cost = self._tour_cost(tour, pair_routes)
        total_time_ms = (time.perf_counter() - t_start) * 1000.0

        # Preserve the API's established result keys for the dashboard and AI summary.
        return {
            "pathfinding_algorithm": path_algo.upper(),
            "tsp_strategy": tsp_strategy.upper(),
            "total_distance_cost": total_cost,
            "total_steps": max(0, len(full_trajectory) - 1),
            "floor_transitions": floor_transitions,
            "nodes_explored": total_explored,
            "execution_time_ms": round(total_time_ms, 4),
            "ordered_stops": ordered_stops,
            "trajectory_3d": full_trajectory,
        }