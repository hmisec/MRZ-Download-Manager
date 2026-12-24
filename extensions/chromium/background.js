const NATIVE_HOST = "org.mrz.downloadmanager";
const MAX_URL_LENGTH = 4096;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "mrz-download-link",
    title: "Download with MRZ Download Manager",
    contexts: ["link", "video", "audio", "image"]
  });
  chrome.storage.local.set({ interceptionEnabled: true, excludedDomains: [] });
});

function isAllowedHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.length === 0 || rawUrl.length > MAX_URL_LENGTH) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function sendToNativeHost(payload) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendNativeMessage(NATIVE_HOST, payload, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: "MRZ Download Manager desktop app is unavailable." });
          return;
        }
        resolve({ ok: true, response });
      });
    } catch {
      resolve({ ok: false, error: "Native Messaging host error." });
    }
  });
}

chrome.contextMenus.onClicked.addListener(async (info) => {
  const url = info.linkUrl || info.srcUrl;
  if (!isAllowedHttpUrl(url)) return;
  await sendToNativeHost({ command: "add_download", url });
});

chrome.downloads.onCreated.addListener(async (item) => {
  const prefs = await chrome.storage.local.get(["interceptionEnabled", "excludedDomains"]);
  if (!prefs.interceptionEnabled) return;
  if (!isAllowedHttpUrl(item.finalUrl || item.url)) return;

  const targetUrl = item.finalUrl || item.url;
  const host = new URL(targetUrl).hostname.toLowerCase();
  const excluded = Array.isArray(prefs.excludedDomains) ? prefs.excludedDomains : [];
  if (excluded.some((d) => host === d || host.endsWith("." + d))) return;

  const result = await sendToNativeHost({
    command: "add_download",
    url: targetUrl,
    filename: item.filename || undefined,
    mimeType: item.mime || undefined
  });

  // Fall back gracefully to the normal browser download if the desktop app is not running.
  if (result.ok) {
    chrome.downloads.cancel(item.id);
  }
});
