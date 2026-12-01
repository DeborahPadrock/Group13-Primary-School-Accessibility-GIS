
// Mchinji District initial map position
const map = L.map('map').setView([-13.33, 32.90], 10);

// OpenStreetMap basemap
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
}).addTo(map);

// Scale indicator
L.control.scale({
    position: 'bottomleft',
    metric: true,
    imperial: false
}).addTo(map);
