
const DASHBOARD_API_BASE_URL = 'http://127.0.0.1:5000/api';

const villageSelect = document.getElementById('village-select');
const villageResultDetails =
    document.getElementById('village-result-details');

const resultVillageName =
    document.getElementById('result-village-name');

let villageLocations = [];

// Load villages into the analysis dropdown
async function loadVillages() {
    try {
        const response = await fetch(
            `${DASHBOARD_API_BASE_URL}/villages`
        );

        if (!response.ok) {
            throw new Error(`HTTP error: ${response.status}`);
        }

        const data = await response.json();

        villageSelect.innerHTML =
            '<option value="">Select a village</option>';

        villageLocations = (data.features || []).map(feature => {
            const village = {
                id: feature.properties.id,
                name: feature.properties.village_name,
                taName: feature.properties.ta_name,
                coordinates: feature.geometry.coordinates
            };

            const option = document.createElement('option');
            option.value = village.id;
            option.textContent = village.name;

            villageSelect.appendChild(option);

            return village;
        });

        console.log(
            `Loaded ${villageLocations.length} villages from API.`
        );

    } catch (error) {
        console.error('Error loading villages:', error);

        villageSelect.innerHTML =
            '<option value="">Unable to load villages</option>';
    }
}

loadVillages();

// ======================================
// SELECT VILLAGE AND SHOW MAP POPUP
// ======================================

villageSelect.addEventListener('change', function () {
    const selectedId = Number(villageSelect.value);

    if (!villageSelect.value) {
        villageResultDetails.hidden = true;
        return;
    }

    const village = villageLocations.find(
        item => item.id === selectedId
    );

    if (!village) return;

    resultVillageName.textContent = village.name;
    villageResultDetails.hidden = false;

    const longitude = village.coordinates[0];
    const latitude = village.coordinates[1];

    // Find the corresponding marker created in layers.js
    const marker = villageMarkers.get(String(village.id));

    // Make sure the village layer is visible
    if (!map.hasLayer(villagesLayer)) {
        map.addLayer(villagesLayer);

        const villageCheckbox =
            document.getElementById('villages-layer');

        if (villageCheckbox) {
            villageCheckbox.checked = true;
        }
    }

    // Zoom to the village and open its popup
    if (marker) {
        map.flyTo(marker.getLatLng(), 13, {
            duration: 1.5
        });

        marker.openPopup();

    } else {
        // Fallback if the marker has not loaded yet
        map.flyTo([latitude, longitude], 13, {
            duration: 1.5
        });

        console.warn(
            `Map marker not found for village: ${village.name}`
        );
    }
});

// ======================================
// SAFELY DISPLAY API TEXT
// ======================================

function escapeDashboardHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[character]);
}

// ======================================
// ACCESSIBILITY CATEGORY STYLING
// ======================================

function setAccessibilityCategory(category) {
    const categoryElement =
        document.getElementById('accessibility-category');

    categoryElement.textContent = category || 'Not available';

    categoryElement.classList.remove(
        'accessibility-well-served',
        'accessibility-moderate',
        'accessibility-underserved'
    );

    if (category === 'Well-served') {
        categoryElement.classList.add(
            'accessibility-well-served'
        );
    } else if (category === 'Moderately served') {
        categoryElement.classList.add(
            'accessibility-moderate'
        );
    } else if (category === 'Underserved') {
        categoryElement.classList.add(
            'accessibility-underserved'
        );
    }
}

// ======================================
// INDIVIDUAL VILLAGE ACCESSIBILITY ANALYSIS
// ======================================

const analyseButton = document.getElementById('analyse-btn');
const analysisResults = document.getElementById('analysis-results');

analyseButton.addEventListener('click', async function () {
    if (!villageSelect.value) {
        alert('Please select a village first.');
        return;
    }

    const selectedId = Number(villageSelect.value);

    const village = villageLocations.find(
        item => item.id === selectedId
    );

    if (!village) return;

    analyseButton.disabled = true;

    analysisResults.innerHTML =
        '<p>Loading accessibility results...</p>';

    try {
        const response = await fetch(
            `${DASHBOARD_API_BASE_URL}/village-accessibility`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    village_id: village.id
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.message || 'Analysis failed.'
            );
        }

        const accessibility = result.accessibility || {};

        const nearestSchool =
            result.nearest_school?.name || 'Not available';

        const distance = accessibility.distance_km !== undefined &&
                         accessibility.distance_km !== null
            ? `${Number(accessibility.distance_km).toFixed(2)} km`
            : 'Not available';

        const category =
            accessibility.category || 'Not available';

        // Update selected village details
        resultVillageName.textContent = village.name;

        document.getElementById('nearest-school').textContent =
            nearestSchool;

        document.getElementById('walking-distance').textContent =
            distance;

        setAccessibilityCategory(category);

        villageResultDetails.hidden = false;

        // Display full analysis result
        analysisResults.innerHTML = `
            <p><strong>Village:</strong>
                ${escapeDashboardHTML(village.name)}
            </p>

            <p><strong>Traditional Authority:</strong>
                ${escapeDashboardHTML(village.taName || 'Not available')}
            </p>

            <p><strong>Nearest Primary School:</strong>
                ${escapeDashboardHTML(nearestSchool)}
            </p>

            <p><strong>Straight-line Distance:</strong>
                ${escapeDashboardHTML(distance)}
            </p>

            <p><strong>Accessibility:</strong>
                ${escapeDashboardHTML(category)}
            </p>
        `;

    } catch (error) {
        console.error('Accessibility analysis error:', error);

        analysisResults.innerHTML = `
            <p><strong>Unable to complete the analysis.</strong></p>
            <p>${escapeDashboardHTML(error.message)}</p>
        `;

    } finally {
        analyseButton.disabled = false;
    }
});

// ======================================
// DASHBOARD ACCESSIBILITY DISTRIBUTION
// ======================================

function updateDistribution(summary) {
    const total = Number(summary.total_villages || 0);

    const wellServed = Number(
        summary.well_served?.count || 0
    );

    const moderate = Number(
        summary.moderately_served?.count || 0
    );

    const underserved = Number(
        summary.underserved?.count || 0
    );

    document.getElementById('well-served-count').textContent =
        wellServed.toLocaleString();

    document.getElementById('moderate-count').textContent =
        moderate.toLocaleString();

    document.getElementById('underserved-count').textContent =
        underserved.toLocaleString();

    const percentage = count => {
        return total > 0 ? (count / total) * 100 : 0;
    };

    document.getElementById('well-served-bar').style.width =
        `${percentage(wellServed)}%`;

    document.getElementById('moderate-bar').style.width =
        `${percentage(moderate)}%`;

    document.getElementById('underserved-bar').style.width =
        `${percentage(underserved)}%`;
}

// ======================================
// LOAD DASHBOARD STATISTICS
// ======================================

async function loadDashboardStatistics() {
    try {
        const [schoolsResponse, summaryResponse] =
            await Promise.all([
                fetch(`${DASHBOARD_API_BASE_URL}/schools`),
                fetch(`${DASHBOARD_API_BASE_URL}/accessibility-summary`)
            ]);

        if (!schoolsResponse.ok || !summaryResponse.ok) {
            throw new Error(
                'Unable to retrieve dashboard statistics.'
            );
        }

        const schoolsData = await schoolsResponse.json();
        const summaryData = await summaryResponse.json();

        const summary = summaryData.summary || {};

        document.getElementById('total-schools').textContent =
            (schoolsData.features || []).length.toLocaleString();

        document.getElementById('total-villages').textContent =
            Number(summary.total_villages || 0).toLocaleString();

        document.getElementById('underserved-villages').textContent =
            Number(summary.underserved?.count || 0).toLocaleString();

        updateDistribution(summary);

    } catch (error) {
        console.error('Dashboard statistics error:', error);
    }
}

loadDashboardStatistics();
