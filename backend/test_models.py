
from sqlalchemy import inspect

from app.database import Base, engine
import app.db_models
from app.db_models import ProviderNegotiationPreference


try:
    inspector = inspect(engine)

    database_tables = set(
        inspector.get_table_names(schema="public")
    )

    model_tables = set(Base.metadata.tables.keys())

    print("Checking database models...\n")

    for table_name in sorted(model_tables):
        if table_name not in database_tables:
            print(f"MISSING TABLE: {table_name}")
            continue

        database_columns = {
            column["name"]
            for column in inspector.get_columns(
                table_name,
                schema="public"
            )
        }

        model_columns = set(
            Base.metadata.tables[table_name].columns.keys()
        )

        missing_columns = model_columns - database_columns

        if missing_columns:
            print(f"{table_name}: Missing columns: {missing_columns}")
        else:
            print(f"{table_name}: OK")

    print("\nModel verification completed.")

finally:
    engine.dispose()
