import argparse
import json

from .config import get_settings
from .db import init_db, seed_catalog, write_transaction


def main() -> None:
    parser = argparse.ArgumentParser(description="Pocket Operator catalogue seed & evaluation CLI")
    parser.add_argument("--reset", action="store_true", help="Reset catalogue items and restaurants from catalog.json")
    parser.add_argument("--item", type=str, help="Item ID to update (e.g. m4)")
    parser.add_argument("--available", type=str, choices=["true", "false"], help="Set availability")
    parser.add_argument("--price", type=int, help="Set price in INR")
    args = parser.parse_args()

    settings = get_settings()
    init_db(settings.db_path)

    if args.reset:
        res = seed_catalog(settings.db_path, settings.catalog_path, force_reset=True)
        print(json.dumps(res, indent=2))
        return

    if args.item:
        with write_transaction(settings.db_path) as conn:
            row = conn.execute("SELECT * FROM menu_items WHERE id = ?", (args.item,)).fetchone()
            if not row:
                raise SystemExit(f"Item {args.item} not found")
            new_avail = int(row["available"]) if args.available is None else (1 if args.available == "true" else 0)
            new_price = int(row["price"]) if args.price is None else args.price
            conn.execute(
                "UPDATE menu_items SET available = ?, price = ? WHERE id = ?",
                (new_avail, new_price, args.item),
            )
            updated = conn.execute("SELECT * FROM menu_items WHERE id = ?", (args.item,)).fetchone()
            print(json.dumps({"id": updated["id"], "price": updated["price"], "available": bool(updated["available"])}, indent=2))
        return

    res = seed_catalog(settings.db_path, settings.catalog_path, force_reset=False)
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
