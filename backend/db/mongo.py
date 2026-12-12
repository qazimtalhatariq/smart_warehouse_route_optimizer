"""Configure the shared MongoDB client, database, collections, and indexes."""

import os
from pymongo import MongoClient, ASCENDING
from dotenv import load_dotenv

load_dotenv()

# Environment variables let local development and hosted services use the same code.
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
DB_NAME = os.getenv("DB_NAME", "smart_warehouse_db")

# MongoClient connects lazily; importing the API does not require an immediate DB call.
client = MongoClient(MONGO_URI)
db = client[DB_NAME]

# Collections used by the API and demo-data seeder.
warehouses_col = db["warehouses"]
products_col = db["products"]
orders_col = db["orders"]

def init_indexes():
    """Create unique lookup indexes for SKUs and order codes.

    MongoDB maintains these indexes; creating them avoids duplicate identifiers
    and lets lookups use indexed keys after initialization.
    """
    products_col.create_index([("sku", ASCENDING)], unique=True)
    orders_col.create_index([("order_code", ASCENDING)], unique=True)
