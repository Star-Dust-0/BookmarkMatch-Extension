document.addEventListener("DOMContentLoaded", () => {
  const toggleStatus = document.getElementById("toggle-status");
  const apiKeyInput = document.getElementById("api-key");
  const toggleKeyButton = document.getElementById("toggle-key");
  const testKeyButton = document.getElementById("test-key");
  const keyStatus = document.getElementById("key-status");
  const modelSelect = document.getElementById("ai-model");
  const maxMatchesInput = document.getElementById("max-matches");
  const placementSelect = document.getElementById("placement");
  const showEmptyInput = document.getElementById("show-empty");
  const saveButton = document.getElementById("save-btn");
  const statusMessage = document.getElementById("status-msg");

  chrome.storage.local.get(
    ["isActive", "apiKey", "aiModel", "maxMatches", "placement", "showEmptyState"],
    (settings) => {
      if (chrome.runtime.lastError) return;
      const config = settings || {};
      toggleStatus.checked = config.isActive !== false;
      apiKeyInput.value = config.apiKey || "";
      modelSelect.value = config.aiModel === "gemini-2.5-flash-lite" ? "gemini-2.5-flash-lite" : "gemini-2.5-flash";
      maxMatchesInput.value = config.maxMatches || 5;
      placementSelect.value = ["auto", "top", "sidebar"].indexOf(config.placement) !== -1 ? config.placement : "auto";
      showEmptyInput.checked = config.showEmptyState === true;
    }
  );

  toggleStatus.addEventListener("change", () => {
    chrome.storage.local.set({ isActive: toggleStatus.checked });
  });

  showEmptyInput.addEventListener("change", () => {
    chrome.storage.local.set({ showEmptyState: showEmptyInput.checked });
  });

  toggleKeyButton.addEventListener("click", () => {
    const hidden = apiKeyInput.type === "password";
    apiKeyInput.type = hidden ? "text" : "password";
    const label = hidden ? "Hide API key" : "Show API key";
    toggleKeyButton.textContent = hidden ? "Hide" : "Show";
    toggleKeyButton.setAttribute("aria-label", label);
    toggleKeyButton.title = label;
  });

  function setKeyStatus(message, tone) {
    keyStatus.textContent = message;
    keyStatus.className = "key-status" + (tone ? " " + tone : "");
  }

  testKeyButton.addEventListener("click", () => {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
      setKeyStatus("Enter a key first.", "error");
      return;
    }

    setKeyStatus("Testing the key...", "pending");
    testKeyButton.disabled = true;

    chrome.runtime.sendMessage(
      { action: "test_api_key", apiKey, aiModel: modelSelect.value },
      (response) => {
        testKeyButton.disabled = false;
        if (chrome.runtime.lastError) {
          setKeyStatus(chrome.runtime.lastError.message, "error");
          return;
        }
        if (response && response.ok) {
          setKeyStatus("Key works.", "success");
          return;
        }
        setKeyStatus((response && response.error) || "The key check failed.", "error");
      }
    );
  });

  saveButton.addEventListener("click", () => {
    const parsedMax = parseInt(maxMatchesInput.value, 10);
    const maxMatches = Math.min(10, Math.max(1, parsedMax || 5));
    maxMatchesInput.value = maxMatches;

    chrome.storage.local.set(
      {
        isActive: toggleStatus.checked,
        apiKey: apiKeyInput.value.trim(),
        aiModel: modelSelect.value,
        maxMatches,
        placement: placementSelect.value,
        showEmptyState: showEmptyInput.checked
      },
      () => {
        if (chrome.runtime.lastError) {
          statusMessage.textContent = "Could not save settings.";
          statusMessage.className = "status-msg error";
          return;
        }
        statusMessage.textContent = "Settings saved.";
        statusMessage.className = "status-msg success";
        window.setTimeout(() => {
          statusMessage.textContent = "";
          statusMessage.className = "status-msg";
        }, 2000);
      }
    );
  });
});
