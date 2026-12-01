import json
from flask import Blueprint, jsonify
from app.database.connection import get_db_connection

villages_bp = Blueprint("villages", __name__)


@villages_bp.route("/villages", methods=["GET"])
def get_villages():
    connection = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute("""
            SELECT
                id,
                village_code,
                village_name,
                ta_code,
                ta_name,
                ST_AsGeoJSON(ST_Transform(geom, 4326))
            FROM gis.villages
            WHERE geom IS NOT NULL;
        """)

        rows = cursor.fetchall()

        features = []

        for row in rows:
            features.append({
                "type": "Feature",
                "geometry": json.loads(row[5]),
                "properties": {
                    "id": row[0],
                    "village_code": row[1],
                    "village_name": row[2],
                    "ta_code": row[3],
                    "ta_name": row[4]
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