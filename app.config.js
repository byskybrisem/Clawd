// app.json'u temel alır. Push (Live Activity uzaktan güncelleme) için gereken
// aps-environment yetkisi yalnızca CI, provisioning profile'ında Push Notifications
// olduğunu doğruladığında (CLAWD_PUSH=1) eklenir; böylece profil güncellenmeden de
// imzalama ve TestFlight bozulmaz.
module.exports = ({ config }) => {
  if (process.env.CLAWD_PUSH === '1') {
    config.ios = config.ios || {};
    config.ios.entitlements = { ...(config.ios.entitlements || {}), 'aps-environment': 'production' };
  }
  return config;
};
