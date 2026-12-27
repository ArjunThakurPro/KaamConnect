# Worker recommendations

Kaam Connect recommendations run in Vanilla JavaScript using the existing
Supabase `worker_public_discovery` view and worker service-area/service tables.
The view supplies each approved worker's average rating and review count; no
database changes or additional services are required.

## Eligibility and sorting

Approved status, selected service category and customer filters are applied
before ranking. Customer location is matched using the existing location
matcher, which checks both the customer search radius and worker service radius
when coordinates are available, and uses the existing area-text fallback
otherwise. The existing availability filter remains based on worker availability
status. Search results are ranked before the existing load-more pagination.

Recommended uses the weighted score by default. Search also supports Highest
Rated, Most Experienced, Lowest Visiting Charge, and Nearest First; the existing
Highest Price sort remains available.

## Score

The configured default weights are rating 0.50, experience 0.30, and visiting
charge 0.20. Rating uses a Bayesian prior of five reviews and the review-count
weighted platform average. If there are no reviews, the platform prior is 3;
both the prior count and neutral platform rating can be configured. Experience
is capped at 15 years. Visiting charges are normalized across eligible workers;
equal listed charges receive equal scores, and a missing charge receives zero
for that factor rather than being treated as free.

The score is used only for ordering and is not rendered to customers.

## Photos

The current public discovery view does not expose worker profile images, and
`profiles.profile_image` is restricted to the profile owner by the existing RLS
policy. Recommendation cards therefore use the worker's initial as a safe
fallback until a public image source is deliberately added; no database policy
or schema is changed as part of this phase.
