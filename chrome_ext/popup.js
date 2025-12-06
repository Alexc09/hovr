const slider = document.getElementById('hoverDelay');
const label = document.getElementById('delayValue');
const checkbox = document.getElementById('pointForm');
const toggle = document.getElementById('extensionEnabled');

// Load from storage
chrome.storage.local.get(['hoverDelay', 'pointForm', 'enabled'], (result) => {
    const hover = result.hoverDelay ?? 1500; // Defaults to 1500 if hoverDelay not set
    const enabled = typeof result.enabled === 'boolean' ? result.enabled : true;

    // Default pointForm to true if not set
    let pointForm;
    if (typeof result.pointForm === 'boolean') {
        pointForm = result.pointForm;
    } else {
        pointForm = true;
        chrome.storage.local.set({ pointForm: true }); // write default once
    }

    slider.value = hover;
    label.textContent = hover;
    checkbox.checked = pointForm;
    toggle.checked = enabled;

    updateBadge(enabled); // local badge on load
});

slider.addEventListener('input', () => {
    const val = parseInt(slider.value);
    label.textContent = val;
    chrome.storage.local.set({ hoverDelay: val });
});

checkbox.addEventListener('change', () => {
    chrome.storage.local.set({ pointForm: checkbox.checked });
});

toggle.addEventListener('change', () => {
    const isEnabled = toggle.checked;
    chrome.storage.local.set({ enabled: isEnabled });
    updateBadge(isEnabled);
});

function updateBadge(enabled) {
    if (enabled) {
        chrome.action.setBadgeText({ text: "ON" });
        chrome.action.setBadgeBackgroundColor({ color: "#d00" });
    } else {
        chrome.action.setBadgeText({ text: "" });
    }
}
