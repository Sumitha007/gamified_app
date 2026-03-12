from app import create_app, db
from sqlalchemy import inspect

app = create_app()
with app.app_context():
    inspector = inspect(db.engine)
    cols = inspector.get_columns('users')
    print('\nUsers table columns:')
    for col in cols:
        print(f"  {col['name']}: {col['type']}")
