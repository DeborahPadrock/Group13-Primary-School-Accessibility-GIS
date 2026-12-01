import json
from flask import Blueprint, jsonify
from app.database.connection import get_db_connection

taareas_bp = Blueprint("areas", __name__)


@taareas_bp.route("/ta-areas", methods=["GET"])
def get_areas():
    connection = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute("""
            SELECT
                id,
                area_name,
                area_type,
                ST_AsGeoJSON(ST_Transform(geom, 4326))
            FROM gis.ta_areas
            WHERE geom IS NOT NULL;
        """)

        rows = cursor.fetchall()

        features = []

        for row in rows:
            features.append({
                "type": "Feature",
                "geometry": json.loads(row[3]),
                "properties": {
                    "id": row[0],
                    "area_name": row[1],
                    "area_type": row[2]
                }
            })

        cursor.close()

        return jsonify({
            "type": "FeatureCollection",
            "features": features
        }), 200

    except Exception as error:
        return jsonify({
            "status": "error",
            "message": str(error)
        }), 500

    finally:
        if connection:
            connection.close()