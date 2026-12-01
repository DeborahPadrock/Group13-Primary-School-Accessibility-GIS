
from flask import Blueprint, jsonify, request
from app.services.accessibility import classify_accessibility
from app.database.connection import get_db_connection

analysis_bp = Blueprint("analysis", __name__)


# 1. Classify accessibility
@analysis_bp.route("/classify", methods=["POST"])
def classify_village():

    data = request.get_json(silent=True)

    if not data or "distance_m" not in data:
        return jsonify({
            "status": "error",
            "message": "Please provide distance_m."
        }), 400

    try:
        result = classify_accessibility(data["distance_m"])

        return jsonify({
            "status": "success",
            "accessibility": result
        }), 200

    except (ValueError, TypeError):
        return jsonify({
            "status": "error",
            "message": "Distance must be a valid non-negative number."
        }), 400


# 2. Calculate route between two road-network nodes
@analysis_bp.route("/route", methods=["POST"])
def calculate_route():

    data = request.get_json(silent=True)

    if not data or "start_node" not in data or "end_node" not in data:
        return jsonify({
            "status": "error",
            "message": "Please provide start_node and end_node."
        }), 400

    try:
        start_node = int(data["start_node"])
        end_node = int(data["end_node"])

        if start_node <= 0 or end_node <= 0:
            raise ValueError()

        connection = get_db_connection()

        try:
            with connection.cursor() as cursor:
                cursor.execute("""
                    SELECT
                        COUNT(*) AS edge_count,
                        COALESCE(SUM(cost), 0) AS total_distance
                    FROM pgr_dijkstra(
                        'SELECT id, source, target, cost, reverse_cost
                         FROM gis.roads',
                        %s,
                        %s,
                        directed := false
                    )
                    WHERE edge <> -1;
                """, (start_node, end_node))

                result = cursor.fetchone()

            if result[0] == 0:
                return jsonify({
                    "status": "error",
                    "message": "No route found between these nodes."
                }), 404

            distance_m = float(result[1])

            return jsonify({
                "status": "success",
                "start_node": start_node,
                "end_node": end_node,
                "distance_m": round(distance_m, 2),
                "distance_km": round(distance_m / 1000, 3)
            }), 200

        finally:
            connection.close()

    except (ValueError, TypeError):
        return jsonify({
            "status": "error",
            "message": "Node IDs must be positive integers."
        }), 400

    except Exception as error:
        return jsonify({
            "status": "error",
            "message": str(error)
        }), 500


# 3. Calculate village accessibility using straight-line distance
@analysis_bp.route("/village-accessibility", methods=["POST"])
def village_accessibility():

    data = request.get_json(silent=True)

    if not data or "village_id" not in data:
        return jsonify({
            "status": "error",
            "message": "Please provide village_id."
        }), 400

    try:
        village_id = int(data["village_id"])

        if village_id <= 0:
            raise ValueError()

        connection = get_db_connection()

        try:
            with connection.cursor() as cursor:

                cursor.execute("""
                    SELECT
                        v.id,
                        v.village_name,
                        s.id,
                        s.school_name,
                        ST_Distance(v.geom, s.geom) AS distance_m
                    FROM gis.villages v
                    CROSS JOIN gis.schools s
                    WHERE v.id = %s
                    ORDER BY ST_Distance(v.geom, s.geom)
                    LIMIT 1;
                """, (village_id,))

                result = cursor.fetchone()

            if result is None:
                return jsonify({
                    "status": "error",
                    "message": "Village or school data not found."
                }), 404

            distance_m = float(result[4])

            accessibility = classify_accessibility(distance_m)

            return jsonify({
                "status": "success",
                "method": "Euclidean straight-line distance",
                "village": {
                    "id": result[0],
                    "name": result[1]
                },
                "nearest_school": {
                    "id": result[2],
                    "name": result[3]
                },
                "accessibility": accessibility,
                "route": None
            }), 200

        finally:
            connection.close()

    except (ValueError, TypeError):
        return jsonify({
            "status": "error",
            "message": "Village ID must be a positive integer."
        }), 400

    except Exception as error:
        return jsonify({
            "status": "error",
            "message": str(error)
        }), 500


# 4. Generate accessibility summary for all villages
@analysis_bp.route("/accessibility-summary", methods=["GET"])
def accessibility_summary():

    connection = None

    try:
        connection = get_db_connection()

        with connection.cursor() as cursor:
            cursor.execute("""
                WITH village_distances AS (
                    SELECT
                        v.id,
                        ST_Distance(v.geom, nearest_school.geom) AS distance_m
                    FROM gis.villages v
                    CROSS JOIN LATERAL (
                        SELECT s.geom
                        FROM gis.schools s
                        WHERE s.geom IS NOT NULL
                        ORDER BY ST_Distance(v.geom, s.geom)
                        LIMIT 1
                    ) AS nearest_school
                    WHERE v.geom IS NOT NULL
                )

                SELECT
                    COUNT(*) AS total_villages,

                    COUNT(*) FILTER (
                        WHERE distance_m <= 3000
                    ) AS well_served,

                    COUNT(*) FILTER (
                        WHERE distance_m > 3000
                        AND distance_m <= 5000
                    ) AS moderately_served,

                    COUNT(*) FILTER (
                        WHERE distance_m > 5000
                    ) AS underserved

                FROM village_distances;
            """)

            result = cursor.fetchone()

        total = result[0]
        well_served = result[1]
        moderately_served = result[2]
        underserved = result[3]

        def calculate_percentage(count):
            if total == 0:
                return 0
            return round((count / total) * 100, 2)

        return jsonify({
            "status": "success",
            "method": "Euclidean straight-line distance",
            "summary": {
                "total_villages": total,
                "well_served": {
                    "count": well_served,
                    "percentage": calculate_percentage(well_served)
                },
                "moderately_served": {
                    "count": moderately_served,
                    "percentage": calculate_percentage(moderately_served)
                },
                "underserved": {
                    "count": underserved,
                    "percentage": calculate_percentage(underserved)
                }
            }
        }), 200

    except Exception as error:
        return jsonify({
            "status": "error",
            "message": str(error)
        }), 500

    finally:
        if connection:
            connection.close()


# 5. Get accessibility results for all villages
@analysis_bp.route("/all-villages-accessibility", methods=["GET"])
def all_villages_accessibility():

    connection = None

    try:
        connection = get_db_connection()

        with connection.cursor() as cursor:
            cursor.execute("""
                SELECT
                    v.id,
                    v.village_name,
                    ST_Y(ST_Transform(v.geom, 4326)) AS latitude,
                    ST_X(ST_Transform(v.geom, 4326)) AS longitude,
                    nearest_school.id AS school_id,
                    nearest_school.school_name,
                    ST_Distance(v.geom, nearest_school.geom) AS distance_m
                FROM gis.villages v

                CROSS JOIN LATERAL (
                    SELECT
                        s.id,
                        s.school_name,
                        s.geom
                    FROM gis.schools s
                    WHERE s.geom IS NOT NULL
                    ORDER BY ST_Distance(v.geom, s.geom)
                    LIMIT 1
                ) AS nearest_school

                WHERE v.geom IS NOT NULL
                ORDER BY v.id;
            """)

            results = cursor.fetchall()

        villages = []

        for row in results:
            distance_m = float(row[6])
            accessibility = classify_accessibility(distance_m)

            villages.append({
                "village_id": row[0],
                "village_name": row[1],
                "latitude": float(row[2]),
                "longitude": float(row[3]),
                "nearest_school": {
                    "id": row[4],
                    "name": row[5]
                },
                "accessibility": accessibility
            })

        return jsonify({
            "status": "success",
            "method": "Euclidean straight-line distance",
            "total_villages": len(villages),
            "villages": villages
        }), 200

    except Exception as error:
        return jsonify({
            "status": "error",
            "message": str(error)
        }), 500

    finally:
        if connection:
            connection.close()


# 6. Generate accessibility statistics by Traditional Authority
@analysis_bp.route("/ta-accessibility-summary", methods=["GET"])
def ta_accessibility_summary():

    connection = None

    try:
        connection = get_db_connection()

        with connection.cursor() as cursor:
            cursor.execute("""
                WITH village_accessibility AS (
                    SELECT
                        v.id AS village_id,
                        ta.area_name AS ta_name,
                        ST_Distance(v.geom, nearest_school.geom) AS distance_m

                    FROM gis.villages v

                    JOIN gis.ta_areas ta
                        ON ST_Within(v.geom, ta.geom)

                    CROSS JOIN LATERAL (
                        SELECT s.geom
                        FROM gis.schools s
                        WHERE s.geom IS NOT NULL
                        ORDER BY ST_Distance(v.geom, s.geom)
                        LIMIT 1
                    ) AS nearest_school

                    WHERE v.geom IS NOT NULL
                )

                SELECT
                    ta_name,
                    COUNT(*) AS total_villages,

                    COUNT(*) FILTER (
                        WHERE distance_m <= 3000
                    ) AS well_served,

                    COUNT(*) FILTER (
                        WHERE distance_m > 3000
                        AND distance_m <= 5000
                    ) AS moderately_served,

                    COUNT(*) FILTER (
                        WHERE distance_m > 5000
                    ) AS underserved

                FROM village_accessibility

                GROUP BY ta_name
                ORDER BY ta_name;
            """)

            results = cursor.fetchall()

        ta_results = []

        for row in results:
            total = row[1]

            def percentage(count):
                if total == 0:
                    return 0
                return round((count / total) * 100, 2)

            ta_results.append({
                "ta_name": row[0],
                "total_villages": total,
                "well_served": {
                    "count": row[2],
                    "percentage": percentage(row[2])
                },
                "moderately_served": {
                    "count": row[3],
                    "percentage": percentage(row[3])
                },
                "underserved": {
                    "count": row[4],
                    "percentage": percentage(row[4])
                }
            })

        return jsonify({
            "status": "success",
            "method": "Euclidean straight-line distance",
            "total_traditional_authorities": len(ta_results),
            "traditional_authorities": ta_results
        }), 200

    except Exception as error:
        return jsonify({
            "status": "error",
            "message": str(error)
        }), 500

    finally:
        if connection:
            connection.close()
