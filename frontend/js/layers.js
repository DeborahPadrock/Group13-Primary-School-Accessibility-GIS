
// Flask backend
const API_BASE_URL = 'http://127.0.0.1:5000/api';

// Map layer groups
const schoolsLayer = L.layerGroup().addTo(map);
const villagesLayer = L.layerGroup().addTo(map);
const roadsLayer = L.layerGroup().addTo(map);
const taLayer = L.layerGroup().addTo(map);

// Marker references required by the simulation
const villageMarkers = new Map();
const originalVillageColors = new Map();
const villageTraditionalAuthorities = new Map();

// Safely escape popup text
function escapeLayerHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[character]);
}

// Load GeoJSON data
async function loadGeoJSON(url, layer, options, layerName) {
    try {
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`HTTP error: ${response.status}`);
        }

        const data = await response.json();
        L.geoJSON(data, options).addTo(layer);

        console.log(`${layerName} loaded successfully.`);
    } catch (error) {
        console.error(`Error loading ${layerName}:`, error);
    }
}

// ======================================
// 1. PRIMARY SCHOOLS
// ======================================

// Custom school icon: square marker with a school building symbol
const schoolIcon = L.divIcon({
    className: '',
    html: `
        <div style="
            width: 16px;
            height: 16px;
            background: #2563eb;
            border: 1.5px solid white;
            border-radius: 3px;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 1px 3px rgba(0,0,0,0.4);
        ">
            <svg
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
            >
                <path
                    d="M3 10L12 3L21 10V21H3V10Z"
                    fill="white"
                />
                <path
                    d="M9 21V14H15V21"
                    fill="#2563eb"
                />
                <path
                    d="M7 11H9V13H7V11Z"
                    fill="#2563eb"
                />
                <path
                    d="M15 11H17V13H15V11Z"
                    fill="#2563eb"
                />
            </svg>
        </div>
    `,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    popupAnchor: [0, -8]
});

loadGeoJSON(
    `${API_BASE_URL}/schools`,
    schoolsLayer,
    {
        pointToLayer: function (feature, latlng) {
            return L.marker(latlng, {
                icon: schoolIcon
            });
        },

        onEachFeature: function (feature, layer) {
            const name =
                feature.properties.school_name ||
                feature.properties.name ||
                'Primary School';

            layer.bindPopup(escapeLayerHTML(name));
        }
    },
    'Schools'
);

// ======================================
// 2. VILLAGES WITH ACCESSIBILITY COLOURS
// ======================================

async function loadAccessibleVillages() {
    try {
        const response = await fetch(
            `${API_BASE_URL}/all-villages-accessibility`
        );

        if (!response.ok) {
            throw new Error(`HTTP error: ${response.status}`);
        }

        const data = await response.json();

        data.villages.forEach(village => {
            const latitude = Number(village.latitude);
            const longitude = Number(village.longitude);

            if (!Number.isFinite(latitude) ||
                !Number.isFinite(longitude)) {
                return;
            }

            const category = village.accessibility?.category;

            let markerColor = '#16a34a';

            if (category === 'Moderately served') {
                markerColor = '#eab308';
            } else if (category === 'Underserved') {
                markerColor = '#dc2626';
            }

            // Circular village marker
            const marker = L.circleMarker(
                [latitude, longitude],
                {
                    radius: 7,
                    fillColor: markerColor,
                    color: '#ffffff',
                    weight: 1.5,
                    fillOpacity: 1
                }
            );

            const villageName = escapeLayerHTML(village.village_name);
            const nearestSchool = escapeLayerHTML(
                village.nearest_school?.name || 'Not available'
            );

            const distance = Number(
                village.accessibility?.distance_km
            );

            const popupDistance = Number.isFinite(distance)
                ? `${distance.toFixed(2)} km`
                : 'Not available';

            marker.bindPopup(`
                <strong>${villageName}</strong>
                <hr>
                <strong>Nearest School:</strong> ${nearestSchool}
                <br>
                <strong>Distance:</strong> ${popupDistance}
                <br>
                <strong>Accessibility:</strong>
                <span style="color:${markerColor};font-weight:bold;">
                    ${escapeLayerHTML(category || 'Not available')}
                </span>
                <br>
                <small>Distance method: Straight-line</small>
            `);

            // Select the village in the analysis workspace
            marker.on('click', function () {
                const villageSelect =
                    document.getElementById('village-select');

                if (!villageSelect) return;

                const villageId = String(village.village_id);

                let matchingOption = Array.from(
                    villageSelect.options
                ).find(option => option.value === villageId);

                if (!matchingOption) {
                    matchingOption = Array.from(
                        villageSelect.options
                    ).find(option =>
                        option.textContent === village.village_name
                    );
                }

                if (matchingOption) {
                    villageSelect.value = matchingOption.value;

                    villageSelect.dispatchEvent(
                        new Event('change')
                    );
                }
            });

            const villageKey = String(village.village_id);

            // Preserve references for simulation functionality
            villageMarkers.set(villageKey, marker);
            originalVillageColors.set(villageKey, markerColor);

            const taName =
                village.ta_name ||
                village.taName ||
                village.traditional_authority ||
                '';

            villageTraditionalAuthorities.set(
                villageKey,
                String(taName)
            );

            marker.addTo(villagesLayer);
        });

        populateTAFilter();

        console.log(
            `${villageMarkers.size} villages loaded successfully.`
        );

    } catch (error) {
        console.error('Error loading accessible villages:', error);
    }
}

// ======================================
// 3. TRADITIONAL AUTHORITY FILTER
// ======================================

function populateTAFilter() {
    const taFilter = document.getElementById('ta-filter');

    if (!taFilter) return;

    const names = [
        ...new Set(
            Array.from(villageTraditionalAuthorities.values())
                .filter(name => name.trim() !== '')
        )
    ].sort();

    taFilter.innerHTML =
        '<option value="">All Traditional Authorities</option>';

    names.forEach(name => {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        taFilter.appendChild(option);
    });
}

// Filter visible village markers by TA
function filterVillagesByTA(selectedTA) {
    villagesLayer.clearLayers();

    villageMarkers.forEach((marker, villageId) => {
        const villageTA =
            villageTraditionalAuthorities.get(villageId) || '';

        if (!selectedTA || villageTA === selectedTA) {
            villagesLayer.addLayer(marker);
        }
    });
}

const taFilter = document.getElementById('ta-filter');

if (taFilter) {
    taFilter.addEventListener('change', function () {
        filterVillagesByTA(this.value);
    });
}

loadAccessibleVillages();

// ======================================
// 4. ROADS AND FOOTPATHS
// ======================================

loadGeoJSON(
    'data/roads.geojson',
    roadsLayer,
    {
        style: function (feature) {
            const isFootpath =
                feature.properties.type === 'footpath';

            return {
                color: isFootpath ? '#16a34a' : '#64748b',
                weight: isFootpath ? 3 : 4
            };
        },

        onEachFeature: function (feature, layer) {
            layer.bindPopup(
                escapeLayerHTML(
                    feature.properties.name || 'Road or footpath'
                )
            );
        }
    },
    'Roads and footpaths'
);

// ======================================
// 5. TRADITIONAL AUTHORITY BOUNDARIES
// ======================================

loadGeoJSON(
    `${API_BASE_URL}/ta-areas`,
    taLayer,
    {
        style: {
            color: '#dc2626',
            weight: 2,
            fillColor: '#fca5a5',
            fillOpacity: 0.1,
            interactive: false
        },

        onEachFeature: function (feature, layer) {
            const name =
                feature.properties.area_name ||
                feature.properties.name ||
                'Traditional Authority';

            layer.bindPopup(escapeLayerHTML(name));
        }
    },
    'Traditional Authority boundaries'
);

// ======================================
// 6. LAYER TOGGLE HELPER
// ======================================

// Layer drawing order
function arrangeMapLayers() {
    taLayer.bringToBack();
    roadsLayer.bringToFront();
    villagesLayer.bringToFront();
    schoolsLayer.bringToFront();
}

// Layer toggle helper
function toggleLayer(checked, layer) {
    if (checked) {
        map.addLayer(layer);
        arrangeMapLayers();
    } else {
        map.removeLayer(layer);
    }
}

// Connect layer checkboxes
const layerControls = [
    ['schools-layer', schoolsLayer],
    ['villages-layer', villagesLayer],
    ['roads-layer', roadsLayer],
    ['ta-layer', taLayer]
];

layerControls.forEach(([elementId, layer]) => {
    const checkbox = document.getElementById(elementId);

    if (!checkbox) return;

    checkbox.addEventListener('change', function () {
        toggleLayer(this.checked, layer);
    });
});
