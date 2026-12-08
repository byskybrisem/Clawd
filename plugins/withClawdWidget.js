// Live Activity widget extension'ını (widget/ klasöründeki SwiftUI dosyaları)
// Xcode projesine ekleyen config plugin. Asıl işi react-native-widget-extension yapar;
// burada Clawd'a özel varsayılanlar sabitlenir.
//
// Widget target adı: <AppAdı>Widgets  => "ClawdWidgets"
// Widget bundle id : <bundleIdentifier>.ClawdWidgets
const widgetPlugin = require('react-native-widget-extension/app.plugin');
const withWidgetExtension = widgetPlugin.default ?? widgetPlugin;

module.exports = function withClawdWidget(config, props = {}) {
  return withWidgetExtension(config, {
    widgetsFolder: 'widget',
    deploymentTarget: '16.4',
    frequentUpdates: true,
    ...props,
  });
};
