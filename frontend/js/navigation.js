
// Sidebar and workspace navigation
const sidebar = document.getElementById('sidebar');
const toggleButton = document.getElementById('sidebar-toggle');

const mainContent = document.querySelector('.main-content');
const mapFocusButton = document.getElementById('map-focus-btn');
const workspaceTitle = document.getElementById('workspace-title');

const navigationLinks = document.querySelectorAll(
    '.nav-item[data-workspace]'
);

// Workspace configuration
const workspaces = {
    dashboard: {
        element: document.getElementById('dashboard-workspace'),
        title: 'Dashboard',
        mapHost: null
    },

    layers: {
        element: document.getElementById('layers-workspace'),
        title: 'Map Layers',
        mapHost: document.getElementById('layers-map-host')
    },

    analysis: {
        element: document.getElementById('analysis-workspace'),
        title: 'Accessibility Analysis',
        mapHost: document.getElementById('analysis-map-host')
    },

    simulation: {
        element: document.getElementById('simulation-workspace'),
        title: 'School Simulation',
        mapHost: document.getElementById('simulation-map-host')
    }
};

// Move the existing map to the selected workspace
function moveMapToWorkspace(workspaceName) {
    const workspace = workspaces[workspaceName];

    if (!workspace || !workspace.mapHost) return;

    const mapElement = document.getElementById('map');

    if (mapElement.parentElement !== workspace.mapHost) {
        workspace.mapHost.appendChild(mapElement);
    }

    // Leaflet needs to recalculate its dimensions after moving
    requestAnimationFrame(() => {
        map.invalidateSize({
            pan: false,
            animate: false
        });
    });

    // A second resize handles the browser's completed layout update
    setTimeout(() => {
        map.invalidateSize({
            pan: false,
            animate: false
        });
    }, 200);
}

// Activate a workspace
function activateWorkspace(workspaceName) {
    const selectedWorkspace = workspaces[workspaceName];

    if (!selectedWorkspace) return;

    // Exit map focus mode when changing workspace
    mainContent.classList.remove('map-focus');
    mapFocusButton.textContent = 'Focus Map';

    // Show the selected workspace and hide the others
    Object.entries(workspaces).forEach(([name, workspace]) => {
        workspace.element.classList.toggle(
            'active',
            name === workspaceName
        );
    });

    // Update sidebar active link
    navigationLinks.forEach(link => {
        const isActive =
            link.dataset.workspace === workspaceName;

        link.classList.toggle('active', isActive);
    });

    // Update header title
    workspaceTitle.textContent = selectedWorkspace.title;

    // Focus button is only useful in geographical workspaces
    mapFocusButton.hidden = workspaceName === 'dashboard';

    // Move the single map to the selected geographical workspace
    moveMapToWorkspace(workspaceName);

    // Store the active workspace on the page for styling if needed
    document.body.dataset.activeWorkspace = workspaceName;
}

// Sidebar navigation
navigationLinks.forEach(link => {
    link.addEventListener('click', function (event) {
        event.preventDefault();

        activateWorkspace(this.dataset.workspace);
    });
});

// Collapse and expand sidebar
toggleButton.addEventListener('click', function () {
    sidebar.classList.toggle('collapsed');

    setTimeout(() => {
        map.invalidateSize({
            pan: false,
            animate: false
        });
    }, 300);
});

// Map focus mode
mapFocusButton.addEventListener('click', function () {
    mainContent.classList.toggle('map-focus');

    const focusEnabled =
        mainContent.classList.contains('map-focus');

    mapFocusButton.textContent = focusEnabled
        ? 'Show Panels'
        : 'Focus Map';

    setTimeout(() => {
        map.invalidateSize({
            pan: false,
            animate: false
        });
    }, 200);
});

// Start with Dashboard selected
activateWorkspace('dashboard');
