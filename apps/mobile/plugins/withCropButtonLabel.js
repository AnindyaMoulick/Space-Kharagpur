// Renames the confirm button on Android's image crop screen.
//
// expo-image-picker's `allowsEditing` crop screen (used for profile photos)
// comes from the android-image-cropper library, whose top-right button reads
// "Crop". Tapping it saves the photo, so "Done" says what it does. The label
// is the library's `crop_image_menu_crop` string resource; an app-level
// string with the same name overrides it at build time.
//
// Native change: takes effect in the next `eas build`, not via `eas update`.
const { AndroidConfig, withStringsXml } = require("expo/config-plugins");

module.exports = function withCropButtonLabel(config, { label = "Done" } = {}) {
  return withStringsXml(config, (cfg) => {
    cfg.modResults = AndroidConfig.Strings.setStringItem(
      [{ $: { name: "crop_image_menu_crop", translatable: "false" }, _: label }],
      cfg.modResults,
    );
    return cfg;
  });
};
