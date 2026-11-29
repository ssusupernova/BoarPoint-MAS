
import os
from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise ValueError("DATABASE_URL is missing from .env")

DATABASE_URL = DATABASE_URL.strip().strip('"').strip("'")

try:
    url = make_url(DATABASE_URL)

    if url.drivername == "postgresql":
        url = url.set(drivername="postgresql+psycopg")

    print("Connection string format: valid")
    print("Database driver:", url.drivername)
    print("Host:", url.host)
    print("Port:", url.port)

    engine = create_engine(url, pool_pre_ping=True)

    with engine.connect() as connection:
        result = connection.execute(text("SELECT version()"))
        print("\nSuccessfully connected to Supabase!")
        print(result.scalar())

except Exception as error:
    print("\nDatabase connection failed:")
    print(type(error).__name__, error)

finally:
    if "engine" in locals():
        engine.dispose()
