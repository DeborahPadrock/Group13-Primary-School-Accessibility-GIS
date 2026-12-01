def classify_accessibility(distance_m):
    """
    Classifies a village based on its walking distance
    to the nearest primary school.

    Distance is supplied in metres.
    """

    if distance_m is None:
        raise ValueError("Distance cannot be empty.")

    distance_m = float(distance_m)

    if distance_m < 0:
        raise ValueError("Distance cannot be negative.")

    distance_km = distance_m / 1000

    if distance_km <= 3:
        category = "Well-served"
        color = "green"

    elif distance_km <= 5:
        category = "Moderately served"
        color = "yellow"

    else:
        category = "Underserved"
        color = "red"

    return {
        "distance_m": round(distance_m, 2),
        "distance_km": round(distance_km, 2),
        "category": category,
        "color": color
    }