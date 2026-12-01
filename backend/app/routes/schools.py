from flask import Blueprint, jsonify
from app.database.connection import get_db_connection

schools_bp = Blueprint("schools", __name__)


@schools_bp.route("/schools", methods=["GET"])
def get_schools():

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute("""
            SELECT
                id,
                emis_number,
                school_name,
                ST_AsGeoJSON(ST_Transform(geom, 4326))
            FROM gis.schools
            WHERE geom IS NOT NULL;
        """)

        rows = cursor.fetchall()

        features = []

        for row in rows:
            features.append({
                "type": "Feature",
                "geometry": __import__("json").loads(row[3]),
                "properties": {
                    "id": row[0],
                    "emis_number": row[1],
                    "school_name": row[2]
                }
            })

        cursor.close()
        connection.close()

        return jsonify({
            "type": "FeatureCollection",
            "features": features
        }), 200

    except Exception as error:
        return jsonify({
            "status": "error",
            "message": str(error)
        }), 500