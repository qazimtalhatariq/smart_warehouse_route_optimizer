import heapq
import time
from typing import Dict, List, Optional, Tuple
from core.grid import Coord3D, WarehouseGraph3D


def shortest_path_3d(
    graph: WarehouseGraph3D, start: Coord3D, goal: Coord3D, algorithm: str = "astar"
) -> dict:
    """Find a shortest route by expanding heap nodes and relaxing their neighbors.

    The heap stores (priority, distance-so-far, coordinate). Dijkstra uses only
    distance-so-far as priority; A* adds the warehouse heuristic. Predecessor
    links reconstruct the route once the goal is selected.

    Dijkstra time: O((V + E) log V); A* adds O(E * L) heuristic work,
    where L is the number of elevators scanned per estimate. Space: O(V + E).
    """
    t0 = time.perf_counter()
    use_heuristic = algorithm.lower() == "astar"

    # g_score tracks the best known path cost; came_from is used to rebuild it.
    open_heap: List[Tuple[float, float, Coord3D]] = []
    g_score: Dict[Coord3D, float] = {start: 0.0}
    came_from: Dict[Coord3D, Optional[Coord3D]] = {start: None}
    visited: set[Coord3D] = set()
    nodes_explored = 0

    h0 = graph.heuristic_3d(start, goal) if use_heuristic else 0.0
    heapq.heappush(open_heap, (h0, 0.0, start))

    while open_heap:
        # Ignore duplicate heap entries for coordinates already finalized.
        _, current_g, current = heapq.heappop(open_heap)

        if current in visited:
            continue
        visited.add(current)
        nodes_explored += 1

        if current == goal:
            # Walk backward from the goal and reverse to obtain start-to-goal order.
            path: List[Coord3D] = []
            curr: Optional[Coord3D] = goal
            while curr is not None:
                path.append(curr)
                curr = came_from[curr]
            path.reverse()
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            return {
                "path": path,
                "cost": round(current_g, 2),
                "nodes_explored": nodes_explored,
                "execution_time_ms": round(elapsed_ms, 4),
            }

        for neighbor, weight in graph.get_neighbors(current):
            if neighbor in visited:
                continue
            # Replace a route only when this path improves the best known cost.
            tentative_g = current_g + weight
            if tentative_g < g_score.get(neighbor, float("inf")):
                g_score[neighbor] = tentative_g
                came_from[neighbor] = current
                f_score = tentative_g + (
                    graph.heuristic_3d(neighbor, goal) if use_heuristic else 0.0
                )
                heapq.heappush(open_heap, (f_score, tentative_g, neighbor))

    # Returning no route as an error prevents callers from treating it as success.
    raise ValueError(f"No valid 3D path found between {start} and {goal}.")


def dijkstra_3d(graph: WarehouseGraph3D, start: Coord3D, goal: Coord3D) -> dict:
    """Run uninformed shortest-path search; O((V + E) log V) time, O(V + E) space."""
    return shortest_path_3d(graph, start, goal, algorithm="dijkstra")


def astar_3d(graph: WarehouseGraph3D, start: Coord3D, goal: Coord3D) -> dict:
    """Run heuristic-guided search; O((V + E) log V + E*L) time, O(V + E) space."""
    return shortest_path_3d(graph, start, goal, algorithm="astar")