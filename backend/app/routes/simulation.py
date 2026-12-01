
from flask import Blueprint, jsonify, request
from app.database.connection import get_db_connection
from app.services.accessibility import classify_accessibility

simulation_bp = Blueprint("simulation", __name__)


# Simulate the impact of adding a proposed primary school
@simulation_bp.route("/simulate-school", methods=["POST"])
def simulate_school():

    data = request.get_json(silent=True)

    if not data or "latitude" not in data or "longitude" not in data:
        return jsonify({
            "status": "error",
            "message": "Please provide latitude and longitude."
        }), 400

    connection = None

    try:
        latitude = float(data["latitude"])
        longitude = float(data["longitude"])

        if not (-90 <= latitude <= 90):
            raise ValueError()

        if not (-180 <= longitude <= 180):
            raise ValueError()

        connection = get_db_connection()

        with connection.cursor() as cursor:

            # Convert proposed location to database CRS
            cursor.execute("""
                SELECT ST_Transform(
                    ST_SetSRID(ST_MakePoint(%s, %s), 4326),
                    21036
                );
            """, (longitude, latitude))

            proposed_location = cursor.fetchone()[0]

            # Calculate overall accessibility statistics
            cursor.execute("""
                WITH village_distances AS (
                    SELECT
                        v.id,

                        ST_Distance(
                            v.geom,
                            nearest_school.geom
                        ) AS current_distance,

                        ST_Distance(
                            v.geom,
                            %s
                        ) AS proposed_distance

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
                    COUNT(*),

                    COUNT(*) FILTER (
                        WHERE current_distance <= 3000
                    ),

                    COUNT(*) FILTER (
                        WHERE current_distance > 3000
                        AND current_distance <= 5000
                    ),

                    COUNT(*) FILTER (
                        WHERE current_distance > 5000
                    ),

                    COUNT(*) FILTER (
                        WHERE LEAST(current_distance, proposed_distance) <= 3000
                    ),

                    COUNT(*) FILTER (
                        WHERE LEAST(current_distance, proposed_distance) > 3000
                        AND LEAST(current_distance, proposed_distance) <= 5000
                    ),

                    COUNT(*) FILTER (
                        WHERE LEAST(current_distance, proposed_distance) > 5000
                    ),

                    COUNT(*) FILTER (
                        WHERE proposed_distance <= 5000
                        AND proposed_distance < current_distance
                    )

                FROM village_distances;
            """, (proposed_location,))

            summary = cursor.fetchone()

            # Retrieve only villages improved by the proposed school
            # and located within 5 km of it
            cursor.execute("""
                WITH village_distances AS (
                    SELECT
                        v.id,
                        v.village_name,

                        ST_Y(
                            ST_Transform(v.geom, 4326)
                        ) AS latitude,

                        ST_X(
                            ST_Transform(v.geom, 4326)
                        ) AS longitude,

                        nearest_school.id AS school_id,
                        nearest_school.school_name,

                        ST_Distance(
                            v.geom,
                            nearest_school.geom
                        ) AS current_distance,

                        ST_Distance(
                            v.geom,
                            %s
                        ) AS proposed_distance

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
                )

                SELECT *
                FROM village_distances

                WHERE proposed_distance <= 5000
                AND proposed_distance < current_distance

                ORDER BY current_distance - proposed_distance DESC;
            """, (proposed_location,))

            benefiting_rows = cursor.fetchall()

        benefiting_villages = []

        for row in benefiting_rows:

            current_distance = float(row[6])
            proposed_distance = float(row[7])

            current_accessibility = classify_accessibility(
                current_distance
            )

            proposed_accessibility = classify_accessibility(
                proposed_distance
            )

            # The proposed school is the new nearest school
            # because it is closer than the previous nearest school.
            new_nearest_school = {
                "id": None,
                "name": "Proposed Primary School"
            }

            benefiting_villages.append({
                "village_id": row[0],
                "village_name": row[1],
                "latitude": float(row[2]),
                "longitude": float(row[3]),

                "current_nearest_school": {
                    "id": row[4],
                    "name": row[5]
                },

                "new_nearest_school": new_nearest_school,

                "current_distance_m": round(current_distance, 2),
                "proposed_distance_m": round(proposed_distance, 2),

                "distance_improvement_m": round(
                    current_distance - proposed_distance, 2
                ),

                "current_category": current_accessibility["category"],
                "current_color": current_accessibility["color"],

                "proposed_category": proposed_accessibility["category"],
                "proposed_color": proposed_accessibility["color"]
            })

        return jsonify({
            "status": "success",
            "method": "Euclidean straight-line distance",

            "proposed_location": {
                "latitude": latitude,
                "longitude": longitude
            },

            "total_villages": summary[0],

            "current": {
                "well_served": summary[1],
                "moderately_served": summary[2],
                "underserved": summary[3]
            },

            "after_proposal": {
                "well_served": summary[4],
                "moderately_served": summary[5],
                "underserved": summary[6]
            },

            "villages_benefiting": summary[7],
            "benefiting_villages": benefiting_villages

        }), 200

    except (ValueError, TypeError):
        return jsonify({
            "status": "error",
            "message": "Please provide valid latitude and longitude."
        }), 400

    except Exception as error:
        import traceback
        traceback.print_exc()

        return jsonify({
            "status": "error",
            "message": str(error)
        }), 500

    finally:
        if connection:
            connection.close()
