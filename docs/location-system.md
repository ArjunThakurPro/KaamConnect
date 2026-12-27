# Location system

The location picker is shared by the homepage, worker registration, customer address management, booking address creation, and nearby-worker search. It uses locally vendored Leaflet 1.9.4 CSS/JavaScript and marker images under `public/vendor/leaflet/`, with SHA-256 Subresource Integrity checks, plus OpenStreetMap tiles. Search uses user-submitted Nominatim queries (not autocomplete), and reverse geocoding runs after explicit map or GPS selection. Coordinates are not persisted until the user confirms the location and saves the containing form. The main local preference is kept in `localStorage` and contains only location fields and source metadata.

## Matching

When coordinates are available, a worker matches if the nearest public service-area centre is within both the worker's `service_radius_km` and the customer's selected radius.

Null or blank coordinates are treated as unavailable, not as `(0, 0)`. When public coordinates are unavailable, the system falls back to exact city, locality, and PIN-code text matching and labels the result as a locality match. Missing coordinates are never converted into invented distances.

Worker service areas can be saved without GPS, map tiles, or geocoding. City,
locality, a valid six-digit PIN code, and the worker's service radius are
required; latitude and longitude are stored as `null` unless a confirmed point
was selected. The radius is stored on `worker_profiles`, while the area record
uses only the columns in `worker_service_areas`.

## Privacy

Worker markers are public service-area centres, not worker residence addresses or live positions. The service-area page provides a privacy reminder not to select a home address. Confirming a map/GPS point is required only when saving coordinates; workers can also save a manually entered area without coordinates. Saved exact customer coordinates remain in the existing `addresses` table only; the frontend preference stores only non-sensitive location fields and no full address.

## Recommendation

Location is an eligibility filter, not a ranking factor. Recommendations use
customer rating, worker experience, and visiting charge only; see
[recommendation-system.md](./recommendation-system.md) for the formula and
eligibility details.
