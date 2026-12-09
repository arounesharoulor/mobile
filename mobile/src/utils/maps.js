import { Linking, Platform } from 'react-native';

/**
 * Launch an installed Maps app at the restaurant's demo coordinates using supported
 * Android intents (`geo:`) with a safe HTTPS Google Maps browser fallback.
 *
 * Note: On Android 11+ (API 30+), `Linking.canOpenURL` returns false in standalone APKs
 * unless `<queries>` is declared for each scheme, whereas `Linking.openURL` invokes
 * `startActivity(ACTION_VIEW)` directly and throws if no handler is installed.
 */
export async function openRestaurantDirections(action) {
  const { latitude, longitude, restaurant_name } = action;
  const label = encodeURIComponent(restaurant_name);
  const geoUrl =
    Platform.OS === 'android'
      ? `geo:${latitude},${longitude}?q=${latitude},${longitude}(${label})`
      : `http://maps.apple.com/?ll=${latitude},${longitude}&q=${label}`;

  const httpsFallback = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

  try {
    await Linking.openURL(geoUrl);
    return {
      outcome: 'Maps opened',
      detail: `Opened Maps app for ${restaurant_name} (${latitude}, ${longitude}).`,
    };
  } catch {
    // No native geo: handler available; try HTTPS browser fallback
  }

  try {
    await Linking.openURL(httpsFallback);
    return {
      outcome: 'Browser fallback opened',
      detail: `No native Maps handler available; opened browser Maps fallback for ${restaurant_name}.`,
    };
  } catch {
    // Neither Maps nor browser could handle the intent
  }

  return {
    outcome: 'Could not open directions',
    detail: `No Maps app or browser handler could open coordinates (${latitude}, ${longitude}).`,
  };
}
