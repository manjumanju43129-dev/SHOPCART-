"""
Initialize the ShopHub database and seed default data.
Run once: python db_init.py
"""
import sys
import os

# Ensure project root is importable
sys.path.insert(0, os.path.dirname(__file__))

from app import app  # type: ignore[import]
from models import db, User  # type: ignore[import]
from werkzeug.security import generate_password_hash  # type: ignore[import]


def init_db():
    with app.app_context():
        db.create_all()
        print("[OK] Database tables created.")

        # Seed a default admin user if none exists
        admin = User.query.filter_by(role='admin').first()
        if not admin:
            admin = User(
                username='admin',
                email='admin@shophub.com',
                phone='+0000000000',
                password_hash=generate_password_hash('admin123'),
                role='admin'
            )
            db.session.add(admin)
            db.session.commit()
            print("[OK] Default admin user created (username: admin, password: admin123)")
        else:
            print("[INFO] Admin user already exists, skipping seed.")

        # Seed a default seller user if none exists
        seller = User.query.filter_by(role='seller').first()
        if not seller:
            seller = User(
                username='seller',
                email='seller@shophub.com',
                password_hash=generate_password_hash('seller123'),
                role='seller'
            )
            db.session.add(seller)
            db.session.commit()
            print("[OK] Default seller user created (username: seller, password: seller123)")
        else:
            print("[INFO] Seller user already exists, skipping seed.")

        print("[OK] Database initialization complete.")


if __name__ == '__main__':
    init_db()
