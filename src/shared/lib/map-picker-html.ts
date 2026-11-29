export const DEFAULT_MAP_CENTER = { latitude: 30.0444, longitude: 31.2357 };

export function buildMapPickerHtml(latitude: number, longitude: number, zoom = 14): string {
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <style>
      html, body, #map { margin: 0; padding: 0; height: 100%; width: 100%; }
    </style>
  </head>
  <body>
    <div id="map"></div>
    <script>
      var selected = { lat: ${latitude}, lng: ${longitude} };
      var map = L.map('map').setView([selected.lat, selected.lng], ${zoom});
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(map);
      var marker = L.marker([selected.lat, selected.lng]).addTo(map);
      function post() {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify(selected));
        }
      }
      map.on('click', function (event) {
        selected.lat = event.latlng.lat;
        selected.lng = event.latlng.lng;
        marker.setLatLng(event.latlng);
        post();
      });
      post();
    </script>
  </body>
</html>`;
}