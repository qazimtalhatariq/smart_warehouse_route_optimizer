from typing import List, Set, Tuple

Coord3D = Tuple[int, int, int]  # (floor, row, col)
HORIZONTAL_DELTAS = ((-1, 0), (1, 0), (0, -1), (0, 1))


class WarehouseGraph3D:
    def __init__(self, warehouse_doc: dict):
        """Store dimensions and index blocked/elevator cells.

        Time and space: O(R + L), for R racks and L elevator locations.
        """
        self.floors: int = warehouse_doc["floors"]
        self.rows: int = warehouse_doc["rows"]
        self.cols: int = warehouse_doc["cols"]
        self.elevator_cost: float = float(warehouse_doc.get("elevator_cost", 5.0))

        self.packing_station: Coord3D = (
            warehouse_doc["packing_station"]["floor"],
            warehouse_doc["packing_station"]["row"],
            warehouse_doc["packing_station"]["col"],
        )

        self.racks: Set[Coord3D] = {
            (r["floor"], r["row"], r["col"]) for r in warehouse_doc.get("racks", [])
        }

        self.elevators: Set[Coord3D] = {
            (e["floor"], e["row"], e["col"]) for e in warehouse_doc.get("elevators", [])
        }

    def is_walkable(self, node: Coord3D) -> bool:
        """Check grid bounds and rack occupancy in O(1) expected time and space."""
        f, r, c = node
        if not (0 <= f < self.floors and 0 <= r < self.rows and 0 <= c < self.cols):
            return False
        return node not in self.racks

    def get_pick_access_point(self, rack_coord: Coord3D) -> Coord3D:
        """Find an adjacent aisle cell; checks at most four neighbors (O(1) time/space)."""
        if self.is_walkable(rack_coord):
            return rack_coord

        f, r, c = rack_coord
        for dr, dc in HORIZONTAL_DELTAS:
            candidate = (f, r + dr, c + dc)
            if self.is_walkable(candidate):
                return candidate
        raise ValueError(f"Rack at {rack_coord} is completely blocked with no adjacent aisle!")

    def get_neighbors(self, node: Coord3D) -> List[Tuple[Coord3D, float]]:
        """Return traversable edges in O(F) time at elevators, O(1) otherwise; O(F) space."""
        f, r, c = node
        neighbors: List[Tuple[Coord3D, float]] = []

        for dr, dc in HORIZONTAL_DELTAS:
            nxt = (f, r + dr, c + dc)
            if self.is_walkable(nxt):
                neighbors.append((nxt, 1.0))

        if node in self.elevators:
            for target_f in range(self.floors):
                if target_f != f and (target_f, r, c) in self.elevators:
                    weight = self.elevator_cost * abs(target_f - f)
                    neighbors.append(((target_f, r, c), weight))

        return neighbors

    def heuristic_3d(self, a: Coord3D, b: Coord3D) -> float:
        """Estimate travel cost; O(L_f) time and O(L_f) temporary space for L_f elevators."""
        if a[0] == b[0]:
            return float(abs(a[1] - b[1]) + abs(a[2] - b[2]))

        floor_penalty = self.elevator_cost * abs(a[0] - b[0])
        same_floor_elevators = [e for e in self.elevators if e[0] == a[0]]
        if not same_floor_elevators:
            return float(abs(a[1] - b[1]) + abs(a[2] - b[2])) + floor_penalty

        min_via_elevator = min(
            (abs(a[1] - e[1]) + abs(a[2] - e[2])) + (abs(e[1] - b[1]) + abs(e[2] - b[2]))
            for e in same_floor_elevators
        )
        return float(min_via_elevator) + floor_penalty