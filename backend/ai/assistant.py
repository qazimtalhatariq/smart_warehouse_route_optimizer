"""Groq-backed order parsing and route explanations with local fallbacks."""

import os
import json
from typing import List
from dotenv import load_dotenv

load_dotenv()

# Groq is optional: the application keeps working with deterministic responses
# when no key is configured or a request to the service fails.
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
groq_client = None
if GROQ_API_KEY:
    from groq import Groq
    groq_client = Groq(api_key=GROQ_API_KEY)


def _fallback_parse_order(user_prompt: str, catalog: List[dict]) -> dict:
    """Match catalog aliases deterministically when the LLM is unavailable.

    Time: O(P*T*A), where P is products, T prompt length, and A aliases per product;
    output space: O(P) in the worst case.
    """
    text = user_prompt.lower()
    matched_skus = []
    matched_names = []

    # Curated synonyms improve matches; catalog name words are added per item below.
    keyword_aliases = {
        "SKU-101": ["keyboard", "mechanical"],
        "SKU-102": ["mouse", "gaming mouse", "wireless"],
        "SKU-103": ["monitor", "4k", "27-inch", "display"],
        "SKU-104": ["dock", "docking", "usb-c"],
        "SKU-201": ["ssd", "nvme", "storage", "2tb"],
        "SKU-202": ["gpu", "graphics", "rtx", "card"],
        "SKU-203": ["ram", "ddr5", "memory", "32gb"],
        "SKU-204": ["headset", "headphones", "audio"],
    }

    for item in catalog:
        sku = item["sku"]
        aliases = keyword_aliases.get(sku, []) + item["name"].lower().split()
        # Match either a descriptive term or the exact SKU from the user prompt.
        if any(word in text for word in aliases) or sku.lower() in text:
            matched_skus.append(sku)
            matched_names.append(item["name"])

    if not matched_skus:
        return {"skus": [], "summary": "No matching products found in request."}

    return {
        "skus": matched_skus,
        "summary": f"Matched {len(matched_skus)} items: {', '.join(matched_names)}",
    }


def parse_natural_language_order(user_prompt: str, catalog: List[dict]) -> dict:
    """
    Converts natural language order text (English/Urdu) into structured SKUs.
    Sends a reduced catalog to Groq when configured and falls back to local
    keyword matching if Groq is absent, unavailable, or returns invalid JSON.
    Local preparation takes O(P) time and O(P) space; network inference is external.
    """
    if not groq_client:
        return _fallback_parse_order(user_prompt, catalog)

    simplified_catalog = [
        {"sku": p["sku"], "name": p["name"], "category": p["category"]}
        for p in catalog
    ]

    prompt = f"""
    Available Warehouse Product Catalog:
    {json.dumps(simplified_catalog, indent=2)}

    User Order Request: "{user_prompt}"

    Extract all matching product SKUs from the catalog.
    Return ONLY valid JSON:
    {{"skus": ["SKU-101"], "summary": "Short confirmation of extracted items"}}
    """

    # Request a machine-readable response so the API returns the same SKU shape
    # whether the data came from Groq or the deterministic fallback.
    try:
        completion = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_object"},
            temperature=0.1,
        )
        return json.loads(completion.choices[0].message.content)
    except Exception:
        return _fallback_parse_order(user_prompt, catalog)


def analyze_route_and_chat(comparison_data: dict, user_question: str = "") -> str:
    """
    Uses Groq for a concise answer when available; otherwise derives the same
    core comparison from the baseline and optimized route metrics.
    Local fallback is O(1) time and space for fixed-size metrics; LLM latency is external.
    """
    if groq_client:
        prompt = f"""
        You are an AI Supply Chain & Algorithm Analyst for a 3D Multi-Floor Smart Warehouse.
        Live 3D Route & Algorithm Metrics:
        {json.dumps(comparison_data, indent=2)}

        User Query: "{user_question or 'Summarize the optimization gains, nodes explored efficiency, and floor transition impact.'}"

        Provide a sharp, concise bullet-pointed analysis (max 120 words) using exact metrics from the JSON.
        """
        try:
            completion = groq_client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.3,
            )
            return completion.choices[0].message.content.strip()
        except Exception:
            pass

    # Derive savings and percentages locally so chat remains useful without Groq.
    baseline = comparison_data.get("baseline", {})
    optimized = comparison_data.get("optimized", {})
    b_cost = baseline.get("total_distance_cost", 0)
    o_cost = optimized.get("total_distance_cost", 0)
    saved = round(b_cost - o_cost, 2)
    pct = round((saved / b_cost) * 100, 1) if b_cost > 0 else 0

    return (
        f"- **Route Efficiency:** A* + 2-Opt reduced total 3D picking distance from **{b_cost}** to **{o_cost}** (saving **{saved} units / {pct}%**).\n"
        f"- **Search Pruning:** 3D Manhattan + Elevator heuristic pruned unnecessary nodes (**{optimized.get('nodes_explored', 0)}** explored vs **{baseline.get('nodes_explored', 0)}** in Dijkstra).\n"
        f"- **Vertical Transitions:** Route executed **{optimized.get('floor_transitions', 0)}** elevator floor changes to batch picks per floor."
    )