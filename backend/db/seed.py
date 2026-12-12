"""Create the sample warehouse, products, and order used by the demo."""

from db.mongo import (
    warehouses_col,
    products_col,
    orders_col,
    init_indexes,
)

def seed_database():
    """Delete and replace demo data in the three application collections.

    This is a destructive development/setup command: run it only when replacing
    the current warehouse, product catalog, and sample orders is intended.
    """
    # Ensure product and order identifiers are unique before inserting the fixtures.
    init_indexes()

    # Clear the three demo collections so rerunning the script stays repeatable.
    warehouses_col.delete_many({})
    products_col.delete_many({})
    orders_col.delete_many({})

    # Define floor dimensions, elevator links, blocked rack cells, and the pick origin.
    warehouse_doc = {
        "warehouse_id": "WH-3D-01",
        "name": "Central Multi-Floor Fulfillment Hub",
        "floors": 2,
        "rows": 6,
        "cols": 8,
        "elevator_cost": 5.0,  # Vertical movement penalty between floors
        "packing_station": {"floor": 0, "row": 5, "col": 0},
        "elevators": [
            {"floor": 0, "row": 0, "col": 7},
            {"floor": 1, "row": 0, "col": 7},
        ],
        "racks": [
            # Floor 0 Racks (Heavy & Fast-Moving Items)
            {"floor": 0, "row": 1, "col": 2},
            {"floor": 0, "row": 1, "col": 3},
            {"floor": 0, "row": 1, "col": 5},
            {"floor": 0, "row": 3, "col": 2},
            {"floor": 0, "row": 3, "col": 3},
            {"floor": 0, "row": 3, "col": 5},
            # Floor 1 Racks (Electronics & High-Value Items)
            {"floor": 1, "row": 1, "col": 2},
            {"floor": 1, "row": 1, "col": 4},
            {"floor": 1, "row": 2, "col": 6},
            {"floor": 1, "row": 4, "col": 2},
            {"floor": 1, "row": 4, "col": 5},
        ],
    }
    warehouses_col.insert_one(warehouse_doc)

    # Each product's location points to a rack coordinate in the warehouse layout.
    products = [
        {"sku": "SKU-101", "name": "Mechanical Keyboard", "category": "Peripherals", "weight_kg": 1.2, "location": {"floor": 0, "row": 1, "col": 2}},
        {"sku": "SKU-102", "name": "Wireless Gaming Mouse", "category": "Peripherals", "weight_kg": 0.3, "location": {"floor": 0, "row": 1, "col": 5}},
        {"sku": "SKU-103", "name": "27-inch 4K Monitor", "category": "Displays", "weight_kg": 6.5, "location": {"floor": 0, "row": 3, "col": 2}},
        {"sku": "SKU-104", "name": "USB-C Docking Station", "category": "Accessories", "weight_kg": 0.6, "location": {"floor": 0, "row": 3, "col": 5}},
        {"sku": "SKU-201", "name": "NVMe SSD 2TB", "category": "Storage", "weight_kg": 0.1, "location": {"floor": 1, "row": 1, "col": 2}},
        {"sku": "SKU-202", "name": "RTX Graphics Card", "category": "Components", "weight_kg": 1.8, "location": {"floor": 1, "row": 1, "col": 4}},
        {"sku": "SKU-203", "name": "32GB DDR5 RAM Kit", "category": "Components", "weight_kg": 0.2, "location": {"floor": 1, "row": 2, "col": 6}},
        {"sku": "SKU-204", "name": "Noise-Cancelling Headset", "category": "Audio", "weight_kg": 0.4, "location": {"floor": 1, "row": 4, "col": 5}},
    ]
    products_col.insert_many(products)

    # Keep one representative order to exercise the route-optimization flow.
    sample_order = {
        "order_code": "ORD-5001",
        "customer_name": "TechZone Distributors",
        "status": "PENDING",
        "items": ["SKU-101", "SKU-103", "SKU-201", "SKU-203", "SKU-204"],
    }
    orders_col.insert_one(sample_order)

    print("Database seeded successfully: 1 Warehouse (2 Floors), 8 Products, 1 Sample Order.")

if __name__ == "__main__":
    seed_database()