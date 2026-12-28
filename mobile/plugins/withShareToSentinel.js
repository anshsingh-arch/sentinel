const { withAndroidManifest, withEntitlementsPlist } = require("expo/config-plugins");

const APP_GROUP_ID = "group.com.sentinel.mobile";

function addShareIntentFilters(androidManifest) {
  const application = androidManifest.manifest.application?.[0];
  if (!application?.activity?.length) return androidManifest;

  const mainActivity =
    application.activity.find((a) => a.$["android:name"] === ".MainActivity") ||
    application.activity[0];

  if (!mainActivity["intent-filter"]) {
    mainActivity["intent-filter"] = [];
  }

  const alreadyAdded = mainActivity["intent-filter"].some((filter) =>
    filter.action?.some((act) => act.$["android:name"] === "android.intent.action.SEND"),
  );

  if (!alreadyAdded) {
    mainActivity["intent-filter"].push({
      $: { "android:label": "Share to Sentinel" },
      action: [{ $: { "android:name": "android.intent.action.SEND" } }],
      category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
      data: [{ $: { "android:mimeType": "text/plain" } }],
    });

    mainActivity["intent-filter"].push({
      $: { "android:label": "Share to Sentinel" },
      action: [{ $: { "android:name": "android.intent.action.SEND" } }],
      category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
      data: [{ $: { "android:mimeType": "image/*" } }],
    });

    mainActivity["intent-filter"].push({
      $: { "android:label": "Share to Sentinel" },
      action: [{ $: { "android:name": "android.intent.action.SEND_MULTIPLE" } }],
      category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
      data: [{ $: { "android:mimeType": "image/*" } }],
    });
  }

  return androidManifest;
}

/**
 * Expo Config Plugin enabling "Share to Sentinel" (Android SEND intents + iOS App Group).
 * Does NOT declare any Accessibility Service or background inbox-reading permissions.
 */
module.exports = function withShareToSentinel(config) {
  config = withAndroidManifest(config, (mod) => {
    mod.modResults = addShareIntentFilters(mod.modResults);
    return mod;
  });

  config = withEntitlementsPlist(config, (mod) => {
    const groups = Array.isArray(mod.modResults["com.apple.security.application-groups"])
      ? mod.modResults["com.apple.security.application-groups"]
      : [];
    if (!groups.includes(APP_GROUP_ID)) {
      groups.push(APP_GROUP_ID);
    }
    mod.modResults["com.apple.security.application-groups"] = groups;
    return mod;
  });

  return config;
};
