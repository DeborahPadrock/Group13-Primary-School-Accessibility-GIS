
// Proposed school simulation variables
let proposedSchoolMarker = null;
let placementActive = false;

// Store original popup contents
const originalVillagePopupContents = new Map();

// API endpoint
const SIMULATION_API_URL =
    'http://127.0.0.1:5000/api/simulate-school';

// Simulation controls
const startPlacementButton =
    document.getElementById('start-placement-btn');

const clearLocationButton =
    document.getElementById('clear-location-btn');

const runSimulationButton =
    document.getElementById('run-simulation-btn');

const simulationStatus =
    document.getElementById('simulation-status');

const simulationResults =
    document.getElementById('simulation-results');

// Convert backend colour names to map colours
function getMapColor(color) {
    const colors = {
        green: '#16a34a',
        yellow: '#eab308',
        red: '#dc2626'
    };

    return colors[color] || color;
}

// Escape HTML before inserting text into the results
function escapeSimulationHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[character]);
}

// Format distances in kilometres
function formatDistance(distanceInMetres) {
    return (Number(distanceInMetres || 0) / 1000).toFixed(2);
}

// Restore original village colours and popups
function restoreVillageAppearance() {
    villageMarkers.forEach((marker, villageId) => {
        const originalColor =
            originalVillageColors.get(villageId);

        if (originalColor) {
            marker.setStyle({
                fillColor: originalColor
            });
        }

        if (originalVillagePopupContents.has(villageId)) {
            marker.setPopupContent(
                originalVillagePopupContents.get(villageId)
            );
        }
    });

    originalVillagePopupContents.clear();
}

// Temporarily apply simulation colours and popup information
function applySimulationColors(villages) {
    villages.forEach(village => {
        const villageId = String(village.village_id);
        const marker = villageMarkers.get(villageId);

        if (!marker) return;

        // Save original popup once
        if (!originalVillagePopupContents.has(villageId)) {
            const popup = marker.getPopup();

            if (popup) {
                originalVillagePopupContents.set(
                    villageId,
                    popup.getContent()
                );
            }
        }

        const proposedColor =
            getMapColor(village.proposed_color);

        marker.setStyle({
            fillColor: proposedColor
        });

        const popupContent = `
            <strong>${escapeSimulationHTML(village.village_name)}</strong>
            <hr>

            <strong>Previous nearest school:</strong>
            ${escapeSimulationHTML(village.current_nearest_school?.name)}
            <br>

            <strong>New nearest school:</strong>
            ${escapeSimulationHTML(village.new_nearest_school?.name)}
            <br>

            <strong>Previous distance:</strong>
            ${formatDistance(village.current_distance_m)} km
            <br>

            <strong>Current accessibility:</strong>
            ${escapeSimulationHTML(village.current_category)}
            <hr>

            <strong>Proposed distance:</strong>
            ${formatDistance(village.proposed_distance_m)} km
            <br>

            <strong>Simulated accessibility:</strong>
            <span style="color:${proposedColor};font-weight:bold;">
                ${escapeSimulationHTML(village.proposed_category)}
            </span>
            <br>

            <strong>Distance improvement:</strong>
            ${formatDistance(village.distance_improvement_m)} km
            <br>

            <small>Method: Straight-line distance</small>
        `;

        marker.setPopupContent(popupContent);
    });
}

// Display simulation statistics and results table
function displaySimulationResults(result) {
    const villages = result.benefiting_villages || [];

    // Summary statistics
    document.getElementById('villages-evaluated').textContent =
        Number(result.total_villages || 0).toLocaleString();

    document.getElementById('villages-improved').textContent =
        Number(result.villages_benefiting || 0).toLocaleString();

    // Calculate average distances for benefiting villages
    if (villages.length > 0) {

        const averageBefore = villages.reduce(
            (total, village) =>
                total + Number(village.current_distance_m || 0),
            0
        ) / villages.length;

        const averageAfter = villages.reduce(
            (total, village) =>
                total + Number(village.proposed_distance_m || 0),
            0
        ) / villages.length;

        document.getElementById('average-before').textContent =
            formatDistance(averageBefore) + ' km';

        document.getElementById('average-after').textContent =
            formatDistance(averageAfter) + ' km';

    } else {
        document.getElementById('average-before').textContent = '—';
        document.getElementById('average-after').textContent = '—';
    }

}

// Start selecting a proposed school location
startPlacementButton.addEventListener('click', function () {
    placementActive = true;

    restoreVillageAppearance();
    simulationResults.hidden = true;

    if (proposedSchoolMarker) {
        map.removeLayer(proposedSchoolMarker);
        proposedSchoolMarker = null;
    }

    runSimulationButton.disabled = true;

    simulationStatus.textContent =
        'Click anywhere on the map to place the proposed school.';

    map.getContainer().style.cursor = 'crosshair';
});

// Listen for map clicks
map.on('click', function (event) {
    if (!placementActive) return;

    if (proposedSchoolMarker) {
        map.removeLayer(proposedSchoolMarker);
    }

    const latitude = event.latlng.lat;
    const longitude = event.latlng.lng;

    proposedSchoolMarker = L.marker(
        [latitude, longitude]
    ).addTo(map);

    proposedSchoolMarker.bindPopup(
        '<strong>Proposed Primary School</strong><br>' +
        'Latitude: ' + latitude.toFixed(5) + '<br>' +
        'Longitude: ' + longitude.toFixed(5)
    ).openPopup();

    simulationStatus.innerHTML = `
        <strong>Location selected</strong><br>
        Latitude: ${latitude.toFixed(5)}<br>
        Longitude: ${longitude.toFixed(5)}
    `;

    runSimulationButton.disabled = false;

    placementActive = false;
    map.getContainer().style.cursor = '';
});

// Clear proposed location and restore original colours
clearLocationButton.addEventListener('click', function () {
    restoreVillageAppearance();

    simulationResults.hidden = true;

    if (proposedSchoolMarker) {
        map.removeLayer(proposedSchoolMarker);
        proposedSchoolMarker = null;
    }

    placementActive = false;
    map.getContainer().style.cursor = '';

    simulationStatus.textContent =
        'No proposed school location selected.';

    runSimulationButton.disabled = true;
});

// Run the proposed school impact analysis
runSimulationButton.addEventListener('click', async function () {
    if (!proposedSchoolMarker) {
        simulationStatus.textContent =
            'Please select a proposed school location first.';
        return;
    }

    const location = proposedSchoolMarker.getLatLng();

    runSimulationButton.disabled = true;

    simulationStatus.innerHTML =
        '<strong>Running simulation...</strong><br>' +
        'Calculating the impact on village accessibility.';

    try {
        const response = await fetch(SIMULATION_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                latitude: location.lat,
                longitude: location.lng
            })
        });

        const result = await response.json();

        if (!response.ok || result.status !== 'success') {
            throw new Error(
                result.message ||
                'The simulation could not be completed.'
            );
        }

        // Apply temporary village colour changes
        applySimulationColors(result.benefiting_villages || []);

        // Display results
        displaySimulationResults(result);

        simulationStatus.innerHTML = `
            <strong>Simulation completed successfully!</strong><br>
            Proposed school location:<br>
            ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}
            <br>
            
            <small>Only improved villages within 5 km are affected to change serving category.</small>
            <br>
            <small>Distance method: Euclidean straight-line distance.</small>
            <br>
            <small>Colour changes are temporary. Clear the location
            to restore the original map.</small>
        `;

    } catch (error) {
        console.error('Simulation error:', error);

        simulationStatus.textContent =
            'Simulation failed: ' + error.message;

        restoreVillageAppearance();

    } finally {
        runSimulationButton.disabled = false;
    }
});
