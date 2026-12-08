import { Linking, Platform } from 'react-native';

/**
 * Launch an installed Maps app at the restaurant's demo coordinates using supported
 * Android intents (`geo:`) with a safe HTTPS Google Maps browser fallback.
 * Never requires current-location permission.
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
    const canGeo = await Linking.canOpenURL(geoUrl);
    if (canGeo) {
      await Linking.openURL(geoUrl);
      return {
        outcome: 'Maps opened',
        detail: `Opened Maps app for ${restaurant_name} (${latitude}, ${longitude}).`,
      };
    }
  } catch {
    // Fall through to HTTPS fallback
  }

  try {
    const canHttps = await Linking.canOpenURL(httpsFallback);
    if (canHttps) {
      await Linking.openURL(httpsFallback);
      return {
        outcome: 'Browser fallback opened',
        detail: `No native Maps handler available; opened browser Maps fallback for ${restaurant_name}.`,
      };
    }
  } catch {
    // Fall through to error
  }

  return {
    outcome: 'Could not open directions',
    detail: `No Maps app or browser handler could open coordinates (${latitude}, ${longitude}).`,
  };
}
