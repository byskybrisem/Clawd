// Live Activity widget extension'ını (widget/ klasöründeki SwiftUI dosyaları)
// Xcode projesine ekleyen config plugin. Asıl işi react-native-widget-extension yapar;
// burada Clawd'a özel varsayılanlar sabitlenir.
//
// Widget target adı: <AppAdı>Widgets  => "ClawdWidgets"
// Widget bundle id : <bundleIdentifier>.ClawdWidgets
const { withXcodeProject } = require('@expo/config-plugins');
const widgetPlugin = require('react-native-widget-extension/app.plugin');
const withWidgetExtension = widgetPlugin.default ?? widgetPlugin;

const TARGET = 'ClawdWidgets';
const FONT = 'ClawdWalk.ttf';

// react-native-widget-extension yalnız .swift / .xcassets'i derleme aşamalarına ekler; yazı tipini
// (widget/ClawdWalk.ttf, hedef klasöre kopyalanır) widget hedefinin Resources aşamasına biz ekleriz.
// Expo mod'ları ters sırada çalışır: bu mod, widget eklentisinden SONRA çalışması için ondan ÖNCE kaydedilir.
function withWidgetFont(config) {
  return withXcodeProject(config, (cfg) => {
    const proj = cfg.modResults;
    const targets = proj.pbxNativeTargetSection();
    const uuid = Object.keys(targets).find(
      (k) => !k.endsWith('_comment') && String(targets[k].name).replace(/"/g, '') === TARGET,
    );
    if (!uuid) throw new Error(`withClawdWidget: ${TARGET} hedefi bulunamadı`);
    const objs = proj.hash.project.objects;
    // Eklentinin widget grubuna zaten eklediği dosya başvurusu (path "ClawdWalk.ttf")
    const refs = objs.PBXFileReference;
    const ref = Object.keys(refs).find((k) => !k.endsWith('_comment') && String(refs[k].path).replace(/"/g, '') === FONT);
    if (!ref) throw new Error(`withClawdWidget: ${FONT} dosya başvurusu bulunamadı (widget/ klasöründe mi?)`);
    // Widget hedefinin kendi Resources aşaması
    const phase = targets[uuid].buildPhases
      .map((p) => p.value)
      .find((v) => objs.PBXResourcesBuildPhase && objs.PBXResourcesBuildPhase[v]);
    if (!phase) throw new Error(`withClawdWidget: ${TARGET} Resources aşaması bulunamadı`);
    const res = objs.PBXResourcesBuildPhase[phase];
    if (res.files.some((f) => /ClawdWalk\.ttf/.test(f.comment || ''))) return cfg;
    const bf = proj.generateUuid();
    objs.PBXBuildFile[bf] = { isa: 'PBXBuildFile', fileRef: ref, fileRef_comment: FONT };
    objs.PBXBuildFile[`${bf}_comment`] = `${FONT} in Resources`;
    res.files.push({ value: bf, comment: `${FONT} in Resources` });
    return cfg;
  });
}

module.exports = function withClawdWidget(config, props = {}) {
  config = withWidgetFont(config);
  return withWidgetExtension(config, {
    widgetsFolder: 'widget',
    deploymentTarget: '16.4',
    frequentUpdates: true,
    ...props,
  });
};
