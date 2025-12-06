
let hoverTimer = null;
let tooltip = null; // null if tooltip is removed. Else, it'll be a <div>
const summaryCache = new Map();
// Allow for a short delay between hovering over our URL/tooltip; don't remove the tooltip prematurely
const urlToolTipTransitionDelay = 100

// Settings cache (updated live)
let hoverDelay = 1500;
let isEnabled = true;
let pointForm = true;

let hideTimer = null
let linkHovered = false;
let tooltipHovered = false;

// ---- Load settings once, then listen for changes ----
chrome.storage.local.get(['hoverDelay', 'enabled', 'pointForm'], (result) => {
  hoverDelay = result.hoverDelay ?? hoverDelay;
  isEnabled = result.enabled ?? isEnabled;
  pointForm = result.pointForm ?? pointForm;
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.hoverDelay) hoverDelay = changes.hoverDelay.newValue ?? hoverDelay;
  if (changes.enabled) isEnabled = changes.enabled.newValue ?? isEnabled;
  if (changes.pointForm) pointForm = changes.pointForm.newValue ?? pointForm;
});

// Listen for hover
document.addEventListener('mouseover', function (e) {
  if (!isEnabled) return; // Don't run anything if extension is disabled

  // If we're not hovering over a URL, don't run the function
  const target = e.target;
  if (!(target && target.tagName === 'A' && target.href)) return;

  // If we're hovering over a URL, proceed. Extract the URL
  const url = target.href;
  // We'll store the summarized result in our cache
  const cacheKey = `${url}|${pointForm}`;

  // Track link hover state
  target.addEventListener('mouseenter', () => {
    linkHovered = true;
  });
  target.addEventListener('mouseleave', () => {
    linkHovered = false;
    clearHoverTimer(); // Stop the hoverTimer task, ensuring the tooltip won't appear
    maybeRemoveTooltip();
  });

  // We execute the function inside setTimeout, after waiting for hoverDelay ms
  // hoverTimer returns the ID of this timeout.
  // If we clearTimeout(hoverTimer) before the wait for hoverDelay ends, then we cancel this task
  hoverTimer = setTimeout(() => {
    // The text in our tooltip is shown either via
    //    1) updateTooltipText() if we don't have it cached it
    //    2) showTooltip(text) if we already have cached it
    // If we've cached the summarized result, just use that cache value for display
    if (summaryCache.has(cacheKey)) {
      showTooltip(summaryCache.get(cacheKey), e.clientX, e.clientY); // pageX, pageY is the coordinates of our mouse cursor from the mouseover event
    } else {
      // If not, send a request to our endpoint, cache the result and display it
      showTooltip("", e.clientX, e.clientY, true);

      chrome.runtime.sendMessage(
        { action: 'fetchSummary', url, pointForm },
        (response) => {
          if (response?.summary) {
            // // Only save & display the result if our cursor is still hovered over either the link/tooltip
            // if (linkHovered || tooltipHovered) {
            summaryCache.set(cacheKey, response.summary); // Store summary in cache
            updateTooltipText(response.summary); // Display summary
            // }
          } else {
            console.error("Error getting summary:", response?.error);
            updateTooltipText("❌ Failed to load summary.");
          }
        }
      );
    }
  }, hoverDelay);
});

const style = document.createElement('style');
style.innerHTML = `
  .skeleton-tooltip {
  background: linear-gradient(
    90deg,
    #e0e0e0 25%,
    #f5f5f5 50%,
    #e0e0e0 75%
  );
  background-size: 300% 100%;
  width: 100%;
  height: 100%;
  animation: shimmer 3s linear infinite;
}

  @keyframes shimmer {
    0% { background-position: -200% 0; }
    100% { background-position: 200% 0; }
  }
`;
document.head.appendChild(style);

function handleMouseLeaveLink() {
  clearHoverTimer();
  setupTooltipHide();
}

function clearHoverTimer() {
  if (hoverTimer) {
    clearTimeout(hoverTimer);
    hoverTimer = null;
  }
}

// x, y are the coordinates of our mouse pointer
function showTooltip(text, x, y, isLoading = false) {
  removeTooltip();

  tooltipHovered = false;
  tooltip = document.createElement('div');

  // Register tooltip hovered state
  tooltip.addEventListener('mouseenter', () => {
    tooltipHovered = true;
  });
  tooltip.addEventListener('mouseleave', () => {
    tooltipHovered = false;
    maybeRemoveTooltip();
  });

  // Dimensions of our tooltip box
  const tooltipWidth = 300;
  const tooltipHeight = 200;
  const min_away_from_top = 20; // The minimum distance we want our tooltip to be away from the top. If this is hit, we render the tooltip below of our cursor
  const min_away_from_right = 10 // The minimum distance we want our tooltip to be away from the right. If this is hit, we render the tooltip on the left of our cursor
  const cursorGap = 15; // The x/y gap between our cursor and the top left of our tooltip box

  // If there's not enough room above, we create the tooltip below the cursor
  // window.scrollY tells us how many pixels the document is currently scrolled down.
  const spaceAbove = y - cursorGap;
  // window.innerHeight is the full height of our viewport
  const spaceBelow = window.innerHeight - y - cursorGap;

  // Set tooltip to be at most 10px away from the right of the screen. We don't want it any nearer to the right side
  let left = x + cursorGap;
  const maxX = window.innerWidth - tooltipWidth - min_away_from_right;
  if (left > maxX) left = maxX;

  let top;
  // If we have more space below our cursor than above, render the tooltip below our cursor
  if (spaceBelow >= tooltipHeight || spaceBelow > spaceAbove) {
    top = y + cursorGap;
  } else {
    // If we have more space above our cursor than below, render the tooltip above our cursor
    top = y - tooltipHeight - cursorGap;
  }

  // Safety clamp so we don't render the tooltip above our cursor, if that causes it to overflow our viewport
  if (top < min_away_from_top) top = y + cursorGap;

  top += window.scrollY // Convert from relative to absolute coords, because we're rendering the tooltip using absolute coords
  left += window.scrollX

  // Tooltip styling
  tooltip.style.position = 'absolute';
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
  tooltip.style.width = `${tooltipWidth}px`;
  tooltip.style.height = `${tooltipHeight}px`;
  tooltip.style.overflowY = 'auto';
  tooltip.style.overflowX = 'hidden';
  tooltip.style.padding = '0px';
  tooltip.style.background = '#fff';
  tooltip.style.border = '1px solid #ccc';
  tooltip.style.boxShadow = '0 0 10px rgba(0,0,0,0.1)';
  tooltip.style.borderRadius = '8px';
  tooltip.style.zIndex = 10000;
  tooltip.style.fontSize = '14px';
  tooltip.style.lineHeight = '1.4';
  tooltip.style.color = '#333';
  tooltip.style.fontFamily = 'Arial, sans-serif';
  tooltip.style.display = 'block';
  tooltip.style.textAlign = 'left';

  if (isLoading) {
    tooltip.innerHTML = `
    <div class="skeleton-tooltip"
         style="width: 100%; height: 100%; border-radius: 8px;">
    </div>
  `;
  } else {
    let inner = document.createElement("div");
    inner.style.width = "100%";
    inner.style.whiteSpace = "pre-wrap";
    inner.style.padding = "10px";
    inner.textContent = text;
    tooltip.appendChild(inner);

    tooltip.scrollTop = 0;
  }

  document.body.appendChild(tooltip);

  // document.addEventListener('click', removeTooltip, { once: true });
  window.addEventListener('scroll', removeTooltip, { once: true });
}



function updateTooltipText(text) {
  if (!tooltip) return;

  // Clear existing children (skeleton or previous content)
  tooltip.innerHTML = "";

  const inner = document.createElement("div");
  inner.style.width = "100%";
  inner.style.whiteSpace = "pre-wrap";
  inner.style.padding = "10px";
  inner.textContent = text;

  tooltip.appendChild(inner);
  tooltip.scrollTop = 0;
}

// If we hover away from the elem, remove the tooltip
function setupTooltipHide(elem) {
  if (elem) { // If tooltip is currently showing, register its removal once our mouse leaves the tooltip
    elem.addEventListener('mouseleave', removeTooltip, { once: true });
  }
}

function removeTooltip() {
  if (tooltip) {
    tooltip.remove();
    tooltip = null;
  }
}

// Remove tooltip ONLY if we've exited both the URL and the tooltip
// We include a small delay of 150ms, in case we're hovering our cursor from the URL over to the tooltip & vice versa. IN that case, we don't remove the tooltip
function maybeRemoveTooltip() {
  // cancel any existing hide timer
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }

  // schedule delayed removal
  hideTimer = setTimeout(() => {
    if (!linkHovered && !tooltipHovered) {
      removeTooltip();
    }
    hideTimer = null;
  }, urlToolTipTransitionDelay); // delay in ms
}

