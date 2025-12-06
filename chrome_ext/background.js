
// Use the manifest.json to run the content.js script. We don't run it here

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ enabled: true });
  chrome.action.setBadgeText({ text: "ON" });
  chrome.action.setBadgeBackgroundColor({ color: "#d00" });
});

chrome.action.onClicked.addListener(() => {
  chrome.storage.local.get("enabled", (data) => {
    const currentlyEnabled = data.enabled ?? true;
    const newEnabled = !currentlyEnabled;

    chrome.storage.local.set({ enabled: newEnabled }, () => {
      if (newEnabled) {
        chrome.action.setBadgeText({ text: "ON" });
        chrome.action.setBadgeBackgroundColor({ color: "#d00" });
      } else {
        chrome.action.setBadgeText({ text: "" });
      }
      // No executeScript here — content.js is already present via manifest.
      // It will start/stop reacting based on the `enabled` value.
    });
  });
});

// Message handler to fetch summaries from the local server
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request && request.action === "fetchSummary" && request.url) {
    const url = `http://localhost:3000/summarize?url=${encodeURIComponent(request.url)}&point_form=${request.pointForm}`;

    fetch(url)
      .then((res) => res.json())
      .then((data) => sendResponse({ summary: data.summary }))
      .catch((err) => {
        console.error("Error from background fetch:", err);
        sendResponse({ error: err.message });
      });

    // Keep the message channel open for alocal sendResponse
    return true;
  }
});
