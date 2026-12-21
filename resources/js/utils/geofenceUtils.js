export const getGoogleMapsUrl = (lat, lng) => `https://www.google.com/maps?q=${lat},${lng}`;

export const OFFICE_COORDS = {
  lat: Number(import.meta.env.VITE_OFFICE_LAT || -6.3017),
  lng: Number(import.meta.env.VITE_OFFICE_LNG || 107.1705),
  radiusMeters: Number(import.meta.env.VITE_OFFICE_RADIUS_METERS || 150),
  name: import.meta.env.VITE_OFFICE_NAME || 'PT Yahata Fastener Indonesia',
};

export const DRIVER_BASECAMP_ZONES = [
  {
    id: 2,
    code: 'driver-orange-county',
    name: 'Orange County Lippo Cikarang',
    address: 'Jl. Orange County Boulevard, Cibatu, Cikarang Sel., Kabupaten Bekasi, Jawa Barat 17532',
    zone_group: 'driver',
    latitude: -6.3303161,
    longitude: 107.1645954,
    radius_meters: 150,
    is_active: true,
    google_maps_url: getGoogleMapsUrl(-6.3303161, 107.1645954),
  },
  {
    id: 3,
    code: 'driver-crown-court',
    name: 'Apartemen Crown Court Executive Condominium',
    address: 'Jl. Pajajaran, Cibatu, Cikarang Sel., Kabupaten Bekasi, Jawa Barat 17530',
    zone_group: 'driver',
    latitude: -6.3296626,
    longitude: 107.1347426,
    radius_meters: 150,
    is_active: true,
    google_maps_url: getGoogleMapsUrl(-6.3296626, 107.1347426),
  },
];

export const DEFAULT_GEOFENCE_ZONES = [
  {
    id: 1,
    code: 'office-main',
    name: OFFICE_COORDS.name,
    address: null,
    zone_group: 'office',
    latitude: OFFICE_COORDS.lat,
    longitude: OFFICE_COORDS.lng,
    radius_meters: OFFICE_COORDS.radiusMeters,
    is_active: true,
    google_maps_url: getGoogleMapsUrl(OFFICE_COORDS.lat, OFFICE_COORDS.lng),
  },
  ...DRIVER_BASECAMP_ZONES,
];

/**
 * Haversine formula to calculate distance between two GPS coordinates in meters.
 */
export function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Earth's radius in meters
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const clampedA = Math.min(1, Math.max(0, a));

  const c = 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));
  return Math.round(R * c);
}

/**
 * Evaluate GPS coordinates against one or more active geofence zones.
 */
export function evaluateGeofenceZones(latitude, longitude, zones = DEFAULT_GEOFENCE_ZONES) {
  const activeZones = Array.isArray(zones)
    ? zones.filter((z) => z && (z.is_active !== undefined ? Boolean(z.is_active) : true))
    : [];

  let nearestValid = null;
  let nearestOverall = null;

  const checkedZones = activeZones.map((zone) => {
    const zLat = Number(zone.latitude !== undefined ? zone.latitude : zone.lat);
    const zLng = Number(zone.longitude !== undefined ? zone.longitude : zone.lng);
    const radiusMeters = Math.round(
      Number(zone.radius_meters !== undefined ? zone.radius_meters : zone.radiusMeters)
    );
    const distanceMeters = calculateDistanceMeters(latitude, longitude, zLat, zLng);
    const isWithinRadius = distanceMeters <= radiusMeters;

    const entry = {
      ...zone,
      latitude: zLat,
      longitude: zLng,
      radius_meters: radiusMeters,
      distance_meters: distanceMeters,
      is_within_radius: isWithinRadius,
    };

    if (nearestOverall === null) {
      nearestOverall = entry;
    } else if (distanceMeters < nearestOverall.distance_meters) {
      nearestOverall = entry;
    }

    if (isWithinRadius) {
      if (nearestValid === null) {
        nearestValid = entry;
      } else if (distanceMeters < nearestValid.distance_meters) {
        nearestValid = entry;
      }
    }

    return entry;
  });

  const selected = nearestValid !== null ? nearestValid : nearestOverall;

  return {
    isInside: nearestValid !== null,
    selected,
    zones: checkedZones,
  };
}

/**
 * Request live browser geolocation and validate against office radius or custom zones array.
 */
export function checkRealBrowserLocation(zones = null) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation tidak didukung oleh browser ini.'));
      return;
    }

    const targets = Array.isArray(zones)
      ? zones
      : [
          {
            code: 'office-main',
            name: OFFICE_COORDS.name,
            zone_group: 'office',
            latitude: OFFICE_COORDS.lat,
            longitude: OFFICE_COORDS.lng,
            radius_meters: OFFICE_COORDS.radiusMeters,
            is_active: true,
          },
        ];

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const result = evaluateGeofenceZones(latitude, longitude, targets);
        resolve({
          lat: latitude,
          lng: longitude,
          distance: result.selected ? result.selected.distance_meters : null,
          isInside: result.isInside,
          zone: result.selected,
          zones: result.zones,
        });
      },
      (err) => {
        const msg = err?.message ? err.message : 'Gagal mengakses izin GPS browser.';
        reject(new Error(msg));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}