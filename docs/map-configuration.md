# Map configuration

The browser map uses the pinned stable Leaflet 1.9.4 CDN release and OpenStreetMap tiles:

`https://tile.openstreetmap.org/{z}/{x}/{y}.png`

The shared Leaflet loader waits for its stylesheet before resolving, so map instances are not created with missing Leaflet layout rules. Leaflet tiles must retain their native dimensions; do not apply global image sizing to `.leaflet-container img`. Map containers must have an explicit height and call `invalidateSize()` after becoming visible or being resized.

Leaflet attribution is enabled and visible. Keep normal tile request behaviour; do not prefetch or bulk-download tiles.

Geocoding uses Nominatim only after a user submits a location search or selects a map point. Never issue requests while the user is typing. Requests are serialized and spaced by at least one second. A permitted local cache may be retained in the browser.

Production deployments should use HTTPS and should consider an official geocoding provider or a suitable OSM tile/geocoding policy compliant hosting arrangement before increasing traffic.
