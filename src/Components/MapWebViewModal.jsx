import React, {useEffect, useMemo} from 'react';
import {
  ActivityIndicator,
  Modal,
  PermissionsAndroid,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {WebView} from 'react-native-webview';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {scale, verticalScale} from 'react-native-size-matters';
import {Colors} from '../../important/Colors';
import {PoppinsFont} from '../Constants/fonts';
import {useLanguage} from '../Localization/LanguageContext';

export const buildGoogleMapsDestination = item => {
  const addressParts = [
    item?.Shipping_address_2,
    item?.Shipping_postal_code,
    item?.Shipping_city,
  ]
    .map(part => (part ? String(part).trim() : ''))
    .filter(Boolean);

  if (addressParts.length === 0) {
    return null;
  }

  const joined = addressParts.join(', ');
  const hasCountry = /\b(germany|deutschland)\b/i.test(joined);
  const fullAddress = hasCountry ? joined : `${joined}, Germany`;
  const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`;

  return {
    fullAddress,
    url,
    street: item?.Shipping_address_2 ? String(item.Shipping_address_2).trim() : '',
    postalCode: item?.Shipping_postal_code ? String(item.Shipping_postal_code).trim() : '',
    city: item?.Shipping_city ? String(item.Shipping_city).trim() : '',
  };
};

const buildMapHtml = address => {
  const safeAddressJson = JSON.stringify(address || '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
    html, body, #map { width: 100%; height: 100%; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; overflow: hidden; background: #e5e7eb; }

    /* Top Turn-by-Turn Navigation Banner */
    #nav-banner {
      display: none;
      position: fixed;
      top: 10px;
      left: 10px;
      right: 10px;
      z-index: 1000;
      background: #0f5338;
      color: #fff;
      border-radius: 14px;
      padding: 12px 14px;
      box-shadow: 0 6px 18px rgba(0,0,0,0.28);
      align-items: center;
      gap: 12px;
    }
    #nav-banner.active { display: flex; }
    #nav-icon {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: rgba(255,255,255,0.16);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
      flex-shrink: 0;
    }
    #nav-text { flex: 1; min-width: 0; }
    #nav-dist { font-size: 18px; font-weight: 700; line-height: 1.15; }
    #nav-instr { font-size: 13px; opacity: 0.92; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    /* Map Floating Controls */
    .map-controls {
      position: fixed;
      right: 12px;
      bottom: 180px;
      z-index: 900;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .ctrl-btn {
      width: 42px;
      height: 42px;
      border-radius: 21px;
      border: none;
      background: #fff;
      color: #1f2937;
      font-size: 18px;
      font-weight: 600;
      box-shadow: 0 2px 10px rgba(0,0,0,0.2);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .ctrl-btn:active { background: #f3f4f6; transform: scale(0.96); }

    /* Bottom Sheet */
    #bottom-sheet {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 1000;
      background: #fff;
      border-top-left-radius: 18px;
      border-top-right-radius: 18px;
      padding: 12px 16px 16px;
      box-shadow: 0 -4px 20px rgba(0,0,0,0.15);
    }
    .sheet-handle {
      width: 38px;
      height: 4px;
      background: #d1d5db;
      border-radius: 2px;
      margin: 0 auto 10px;
    }
    #dest-title {
      font-size: 15px;
      font-weight: 700;
      color: #111827;
      line-height: 1.3;
    }
    #route-meta {
      font-size: 13px;
      color: #4b5563;
      margin-top: 4px;
      min-height: 18px;
    }
    .meta-highlight { color: #16a34a; font-weight: 700; }
    .meta-warn { color: #b45309; font-weight: 500; }

    .btn-row {
      display: flex;
      gap: 10px;
      margin-top: 12px;
    }
    .action-btn {
      flex: 1;
      border: none;
      border-radius: 24px;
      padding: 11px 14px;
      font-size: 14px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      cursor: pointer;
    }
    .btn-directions {
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
    }
    .btn-start {
      background: #1a73e8;
      color: #fff;
    }
    .btn-stop {
      background: #dc2626;
      color: #fff;
    }
    .btn-steps {
      flex: 0 0 auto;
      background: #f3f4f6;
      color: #374151;
      padding: 11px 14px;
    }
    .action-btn:disabled { opacity: 0.55; }

    /* Steps Drawer */
    #steps-panel {
      display: none;
      max-height: 160px;
      overflow-y: auto;
      margin-top: 10px;
      border-top: 1px solid #e5e7eb;
      padding-top: 8px;
    }
    #steps-panel.open { display: block; }
    .step-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 7px 2px;
      border-bottom: 1px solid #f3f4f6;
      font-size: 12.5px;
      color: #374151;
      gap: 8px;
    }
    .step-dist { color: #6b7280; font-weight: 600; white-space: nowrap; }

    /* User Pulse Marker */
    .user-dot {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #4285F4;
      border: 3px solid #fff;
      box-shadow: 0 0 0 6px rgba(66, 133, 244, 0.28);
    }

    /* Re-center Pill (Google Maps style when user pans away) */
    #btn-recenter {
      display: none;
      position: fixed;
      left: 12px;
      bottom: 180px;
      z-index: 950;
      background: #fff;
      color: #1a73e8;
      border: none;
      border-radius: 22px;
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 2px 10px rgba(0,0,0,0.22);
      align-items: center;
      gap: 6px;
      cursor: pointer;
    }
    #btn-recenter.visible { display: flex; }
  </style>
</head>
<body>
  <div id="map"></div>

  <button id="btn-recenter">⌖ Re-center</button>

  <div id="nav-banner">
    <div id="nav-icon">➤</div>
    <div id="nav-text">
      <div id="nav-dist">Navigating...</div>
      <div id="nav-instr">Follow the highlighted route</div>
    </div>
  </div>

  <div class="map-controls">
    <button class="ctrl-btn" id="btn-layer" title="Switch Map Layer">🛰️</button>
    <button class="ctrl-btn" id="btn-my-loc" title="My Location">◎</button>
    <button class="ctrl-btn" id="btn-dest-loc" title="Destination">📍</button>
    <button class="ctrl-btn" id="btn-zoom-in" title="Zoom In">+</button>
    <button class="ctrl-btn" id="btn-zoom-out" title="Zoom Out">−</button>
  </div>

  <div id="bottom-sheet">
    <div class="sheet-handle"></div>
    <div id="dest-title">Loading address...</div>
    <div id="route-meta">Locating destination on map...</div>
    <div class="btn-row">
      <button class="action-btn btn-directions" id="btn-directions">🧭 Directions</button>
      <button class="action-btn btn-start" id="btn-start">▶ Start Direction</button>
      <button class="action-btn btn-steps" id="btn-steps" style="display:none;">Steps</button>
    </div>
    <div id="steps-panel"></div>
  </div>

  <script>
    (function() {
      const FULL_ADDRESS = ${safeAddressJson};
      document.getElementById('dest-title').textContent = FULL_ADDRESS || 'Destination';

      // Default center: Germany
      const map = L.map('map', { zoomControl: false, attributionControl: false }).setView([51.1657, 10.4515], 6);

      const streetLayer = L.tileLayer('https://{s}.google.com/vt/lyrs=m&hl=en&x={x}&y={y}&z={z}', {
        maxZoom: 21,
        subdomains: ['mt0', 'mt1', 'mt2', 'mt3']
      }).addTo(map);

      const satLayer = L.tileLayer('https://{s}.google.com/vt/lyrs=y&hl=en&x={x}&y={y}&z={z}', {
        maxZoom: 21,
        subdomains: ['mt0', 'mt1', 'mt2', 'mt3']
      });

      let isSat = false;
      let destCoords = null;
      let userCoords = null;
      let destMarker = null;
      let userMarker = null;
      let routeLine = null;
      let routeLineBorder = null;
      let watchId = null;
      let isNavigating = false;
      let autoFollow = false;
      let routeSteps = [];

      const routeMetaEl = document.getElementById('route-meta');
      const btnDirections = document.getElementById('btn-directions');
      const btnStart = document.getElementById('btn-start');
      const btnSteps = document.getElementById('btn-steps');
      const btnRecenter = document.getElementById('btn-recenter');
      const stepsPanel = document.getElementById('steps-panel');
      const navBanner = document.getElementById('nav-banner');
      const navDistEl = document.getElementById('nav-dist');
      const navInstrEl = document.getElementById('nav-instr');
      const navIconEl = document.getElementById('nav-icon');

      function updateRecenterVisibility() {
        if (isNavigating && !autoFollow) {
          btnRecenter.classList.add('visible');
        } else {
          btnRecenter.classList.remove('visible');
        }
      }

      map.on('dragstart', () => {
        if (autoFollow) {
          autoFollow = false;
          updateRecenterVisibility();
        }
      });

      function formatDistance(meters) {
        if (meters >= 1000) return (meters / 1000).toFixed(1) + ' km';
        return Math.round(meters) + ' m';
      }

      function formatDuration(seconds) {
        const mins = Math.round(seconds / 60);
        if (mins < 60) return mins + ' min';
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return h + ' hr ' + m + ' min';
      }

      function haversineMeters(lat1, lon1, lat2, lon2) {
        const R = 6371000;
        const toRad = d => d * Math.PI / 180;
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
                  Math.sin(dLon/2) * Math.sin(dLon/2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      }

      function getTurnIcon(maneuver) {
        if (!maneuver) return '➤';
        const mod = (maneuver.modifier || '').toLowerCase();
        if (maneuver.type === 'arrive') return '🏁';
        if (mod.includes('left')) return '↰';
        if (mod.includes('right')) return '↱';
        if (mod.includes('uturn')) return '↶';
        return '↑';
      }

      function formatStepInstruction(step) {
        const m = step.maneuver || {};
        const type = m.type || 'continue';
        const mod = m.modifier ? m.modifier + ' ' : '';
        const name = step.name ? ' onto ' + step.name : '';
        if (type === 'depart') return 'Head ' + mod + (step.name ? 'on ' + step.name : '');
        if (type === 'arrive') return 'Arrive at destination';
        return (type.charAt(0).toUpperCase() + type.slice(1)) + ' ' + mod + name;
      }

      async function geocodeAddress(addr) {
        const parts = addr.split(',').map(s => s.trim()).filter(Boolean);
        const candidates = [addr];
        if (parts.length >= 3) {
          // Fallback without street house number or street
          candidates.push(parts.slice(1).join(', '));
        }
        if (parts.length >= 2) {
          candidates.push(parts[parts.length - 2] + ', Germany');
        }

        for (const q of candidates) {
          try {
            const resp = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=de&q=' + encodeURIComponent(q));
            const data = await resp.json();
            if (Array.isArray(data) && data.length > 0) {
              return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), label: data[0].display_name };
            }
          } catch (e) {}
        }
        return null;
      }

      function updateUserMarker(lat, lng) {
        userCoords = { lat, lng };
        const icon = L.divIcon({ className: '', html: '<div class="user-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] });
        if (!userMarker) {
          userMarker = L.marker([lat, lng], { icon }).addTo(map);
        } else {
          userMarker.setLatLng([lat, lng]);
        }
      }

      function getCurrentPositionPromise() {
        return new Promise((resolve, reject) => {
          if (!navigator.geolocation) {
            reject(new Error('Geolocation not supported'));
            return;
          }
          navigator.geolocation.getCurrentPosition(
            pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            err => reject(err),
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
          );
        });
      }

      function renderSteps(steps) {
        routeSteps = steps || [];
        if (routeSteps.length === 0) {
          btnSteps.style.display = 'none';
          stepsPanel.classList.remove('open');
          return;
        }
        btnSteps.style.display = 'flex';
        stepsPanel.innerHTML = routeSteps.map(s => {
          const instr = formatStepInstruction(s);
          const dist = formatDistance(s.distance || 0);
          return '<div class="step-item"><span>' + getTurnIcon(s.maneuver) + ' ' + instr + '</span><span class="step-dist">' + dist + '</span></div>';
        }).join('');
      }

      function updateNavBannerFromPosition(lat, lng) {
        if (!isNavigating || routeSteps.length === 0) return;
        let closestStep = routeSteps[0];
        let minD = Infinity;
        for (const s of routeSteps) {
          const loc = s.maneuver && s.maneuver.location;
          if (!loc) continue;
          const d = haversineMeters(lat, lng, loc[1], loc[0]);
          if (d < minD) {
            minD = d;
            closestStep = s;
          }
        }
        navIconEl.textContent = getTurnIcon(closestStep.maneuver);
        navDistEl.textContent = formatDistance(closestStep.distance || minD);
        navInstrEl.textContent = formatStepInstruction(closestStep);
      }

      async function fetchAndDrawRoute(fitBounds = true) {
        if (!destCoords) {
          routeMetaEl.innerHTML = '<span class="meta-warn">Destination not found on map.</span>';
          return false;
        }
        routeMetaEl.textContent = 'Getting your location & route...';
        try {
          const pos = await getCurrentPositionPromise();
          updateUserMarker(pos.lat, pos.lng);
        } catch (e) {
          routeMetaEl.innerHTML = '<span class="meta-warn">Location permission / GPS unavailable. Showing destination pin.</span>';
          return false;
        }

        try {
          const osrmUrl = 'https://router.project-osrm.org/route/v1/driving/' +
            userCoords.lng + ',' + userCoords.lat + ';' +
            destCoords.lng + ',' + destCoords.lat +
            '?overview=full&geometries=geojson&steps=true';
          const resp = await fetch(osrmUrl);
          const data = await resp.json();

          if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
            const straight = haversineMeters(userCoords.lat, userCoords.lng, destCoords.lat, destCoords.lng);
            routeMetaEl.innerHTML = '<span class="meta-warn">Driving route unavailable from current location (' + formatDistance(straight) + ' away).</span>';
            if (fitBounds) {
              map.setView([destCoords.lat, destCoords.lng], 15);
            }
            return false;
          }

          const route = data.routes[0];
          const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
          if (routeLineBorder) map.removeLayer(routeLineBorder);
          if (routeLine) map.removeLayer(routeLine);
          routeLineBorder = L.polyline(coords, { color: '#174ea6', weight: 9, opacity: 0.9 }).addTo(map);
          routeLine = L.polyline(coords, { color: '#4285F4', weight: 6, opacity: 1 }).addTo(map);

          if (fitBounds) {
            map.fitBounds(routeLine.getBounds(), { padding: [50, 140] });
          }

          const steps = (route.legs && route.legs[0] && route.legs[0].steps) ? route.legs[0].steps : [];
          renderSteps(steps);

          routeMetaEl.innerHTML = '<span class="meta-highlight">' + formatDuration(route.duration) + '</span> (' + formatDistance(route.distance) + ') • Fastest route';
          return true;
        } catch (e) {
          routeMetaEl.innerHTML = '<span class="meta-warn">Unable to load route right now.</span>';
          return false;
        }
      }

      async function startNavigation() {
        if (isNavigating) {
          stopNavigation();
          return;
        }
        const ok = await fetchAndDrawRoute(false);
        isNavigating = true;
        autoFollow = true;
        updateRecenterVisibility();
        btnStart.className = 'action-btn btn-stop';
        btnStart.textContent = '■ Stop';
        navBanner.classList.add('active');

        if (userCoords) {
          map.setView([userCoords.lat, userCoords.lng], 17);
          updateNavBannerFromPosition(userCoords.lat, userCoords.lng);
        }
        if (!ok && destCoords) {
          navIconEl.textContent = '📍';
          navDistEl.textContent = 'Destination';
          navInstrEl.textContent = FULL_ADDRESS;
        }

        if (navigator.geolocation) {
          watchId = navigator.geolocation.watchPosition(
            pos => {
              const lat = pos.coords.latitude;
              const lng = pos.coords.longitude;
              updateUserMarker(lat, lng);
              if (isNavigating) {
                updateNavBannerFromPosition(lat, lng);
                if (autoFollow) {
                  map.panTo([lat, lng], { animate: true });
                }
              }
            },
            () => {},
            { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
          );
        }
      }

      function stopNavigation() {
        isNavigating = false;
        autoFollow = false;
        updateRecenterVisibility();
        if (watchId !== null && navigator.geolocation) {
          navigator.geolocation.clearWatch(watchId);
          watchId = null;
        }
        btnStart.className = 'action-btn btn-start';
        btnStart.textContent = '▶ Start Direction';
        navBanner.classList.remove('active');
      }

      btnDirections.addEventListener('click', () => fetchAndDrawRoute(true));
      btnStart.addEventListener('click', startNavigation);
      btnSteps.addEventListener('click', () => {
        stepsPanel.classList.toggle('open');
      });

      btnRecenter.addEventListener('click', () => {
        autoFollow = true;
        updateRecenterVisibility();
        if (userCoords) {
          map.setView([userCoords.lat, userCoords.lng], 17, { animate: true });
        }
      });

      document.getElementById('btn-zoom-in').addEventListener('click', () => map.zoomIn());
      document.getElementById('btn-zoom-out').addEventListener('click', () => map.zoomOut());
      document.getElementById('btn-dest-loc').addEventListener('click', () => {
        autoFollow = false;
        updateRecenterVisibility();
        if (destCoords) map.setView([destCoords.lat, destCoords.lng], 16);
      });
      document.getElementById('btn-my-loc').addEventListener('click', async () => {
        try {
          const pos = await getCurrentPositionPromise();
          updateUserMarker(pos.lat, pos.lng);
          if (isNavigating) {
            autoFollow = true;
            updateRecenterVisibility();
          }
          map.setView([pos.lat, pos.lng], 16);
        } catch (e) {
          routeMetaEl.innerHTML = '<span class="meta-warn">Enable GPS / location permission to center on you.</span>';
        }
      });
      document.getElementById('btn-layer').addEventListener('click', () => {
        if (isSat) {
          map.removeLayer(satLayer);
          streetLayer.addTo(map);
        } else {
          map.removeLayer(streetLayer);
          satLayer.addTo(map);
        }
        isSat = !isSat;
      });

      // Init: Geocode destination and drop red Google-style pin
      (async function init() {
        const found = await geocodeAddress(FULL_ADDRESS);
        if (found) {
          destCoords = { lat: found.lat, lng: found.lng };
          const redPin = L.divIcon({
            className: '',
            html: '<svg width="32" height="42" viewBox="0 0 32 42" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M16 0C7.163 0 0 7.163 0 16c0 11.2 16 26 16 26s16-14.8 16-26C32 7.163 24.837 0 16 0z" fill="#EA4335" stroke="#B31412" stroke-width="1.5"/><circle cx="16" cy="15.5" r="5.5" fill="#7F0000"/></svg>',
            iconSize: [32, 42],
            iconAnchor: [16, 42],
            popupAnchor: [0, -38]
          });
          destMarker = L.marker([found.lat, found.lng], { icon: redPin }).addTo(map).bindPopup(FULL_ADDRESS).openPopup();
          map.setView([found.lat, found.lng], 16);
          routeMetaEl.textContent = 'Tap Directions or Start Direction below';
        } else {
          routeMetaEl.innerHTML = '<span class="meta-warn">Could not pinpoint exact address. Try zooming on map.</span>';
        }
      })();
    })();
  </script>
</body>
</html>`;
};

const MapWebViewModal = ({visible, url, address, onClose}) => {
  const {t} = useLanguage();

  useEffect(() => {
    if (visible && Platform.OS === 'android') {
      PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      ).catch(() => {});
    }
  }, [visible]);

  const mapHtml = useMemo(() => buildMapHtml(address), [address]);

  const handleShouldStartLoad = request => {
    const reqUrl = request?.url || '';
    // Keep everything strictly inside WebView; never launch external Google Maps app
    if (
      reqUrl.startsWith('http://') ||
      reqUrl.startsWith('https://') ||
      reqUrl.startsWith('about:blank') ||
      reqUrl.startsWith('data:') ||
      reqUrl.startsWith('blob:')
    ) {
      return true;
    }
    return false;
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen">
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeBtn}
            hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
            <Ionicons name="close" size={scale(22)} color={Colors.black} />
          </TouchableOpacity>

          <View style={styles.titleContainer}>
            <Text style={styles.title}>{t('deliveryDestination')}</Text>
            {!!address && (
              <Text style={styles.subtitle} numberOfLines={1}>
                {address}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.webViewContainer}>
          {visible && (!!address || !!url) && (
            <WebView
              source={{html: mapHtml, baseUrl: 'https://localhost'}}
              originWhitelist={['*']}
              style={styles.webView}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              geolocationEnabled={true}
              mixedContentMode="compatibility"
              setSupportMultipleWindows={false}
              startInLoadingState={true}
              onShouldStartLoadWithRequest={handleShouldStartLoad}
              renderLoading={() => (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color={Colors.primary} />
                  <Text style={styles.loadingText}>{t('loadingMap')}</Text>
                </View>
              )}
            />
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scale(12),
    paddingVertical: verticalScale(10),
    paddingTop: Platform.OS === 'android' ? verticalScale(12) : verticalScale(8),
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  closeBtn: {
    padding: scale(4),
    marginRight: scale(8),
  },
  titleContainer: {
    flex: 1,
    marginRight: scale(8),
  },
  title: {
    fontSize: scale(14),
    fontFamily: PoppinsFont.Poppins600,
    color: Colors.black,
  },
  subtitle: {
    fontSize: scale(11),
    fontFamily: PoppinsFont.Poppins400,
    color: Colors.textLighestGrey,
  },
  webViewContainer: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  webView: {
    flex: 1,
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.white,
  },
  loadingText: {
    marginTop: verticalScale(8),
    fontSize: scale(12),
    fontFamily: PoppinsFont.Poppins400,
    color: Colors.textLighestGrey,
  },
});

export default MapWebViewModal;
