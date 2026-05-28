import os
import sys
import time
import django
from django.db import connections
from django.db.utils import OperationalError

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

def wait_for_db():
    print("Waiting for database...")
    db_conn = None
    retries = 30
    while not db_conn and retries > 0:
        try:
            db_conn = connections['default']
            # Try to acquire a cursor to verify connection readiness
            db_conn.cursor()
            print("Database available!")
            return
        except OperationalError as e:
            print(f"Database unavailable ({e}), waiting 1 second... ({retries} retries left)")
            time.sleep(1)
            retries -= 1
    
    print("Database could not be reached. Exiting.")
    sys.exit(1)

if __name__ == '__main__':
    wait_for_db()
