from flask import Blueprint, jsonify
from app.database.connection import get_db_connection

health_bp = Blueprint("health", __name__)


@health_bp.route("/health", methods=["GET"])
def health_check():
    try:
        connection = get_db_connection()

        cursor = connection.cursor()
        cursor.execute("SELECT PostGIS_Full_Version();")

        postgis_version = cursor.fetchone()[0]

        cursor.close()
        connection.close()

        return jsonify({
            "status": "success",
            "message": "Backend and database are connected.",
            "postgis": postgis_version
        }), 200

    except Exception as error:
        return jsonify({
            "status": "error",
            "message": str(error)
        }), 500