import test from "node:test";
import assert from "node:assert/strict";
import { rankWorkers, calculateRecommendationScores } from "../public/js/utils/worker-ranking.js";
import { getEligibleWorkers } from "../public/js/services/recommendation-service.js";

test("high-rated workers are scored higher when other ranking factors match", () => {
  const ranked = rankWorkers([
    { id: "lower", average_rating: 3, review_count: 10, experience_years: 5, visiting_charge: 100 },
    { id: "higher", average_rating: 5, review_count: 10, experience_years: 5, visiting_charge: 100 }
  ]);
  assert.equal(ranked[0].id, "higher");
});

test("experienced workers receive a higher experience contribution", () => {
  const scores = calculateRecommendationScores([
    { experience_years: 5, visiting_charge: 50 },
    { experience_years: 15, visiting_charge: 50 }
  ]);
  assert.ok(scores[1].recommendationFactors.experienceScore > scores[0].recommendationFactors.experienceScore);
});

test("lower visiting charges score higher, including a valid zero charge", () => {
  const ranked = rankWorkers([
    { id: "costs-more", visiting_charge: 100 },
    { id: "free-visit", visiting_charge: 0 }
  ], { platformAverageRating: 3 });
  assert.equal(ranked[0].id, "free-visit");
  assert.equal(ranked[0].recommendationFactors.visitingScore, 1);
});

test("workers without reviews use the neutral prior", () => {
  const [score] = calculateRecommendationScores([
    { average_rating: 0, review_count: 0, visiting_charge: 10 }
  ]);
  assert.equal(score.recommendationFactors.ratingScore, 0.6);
});

test("Bayesian rating uses the review-count weighted platform average", () => {
  const scores = calculateRecommendationScores([
    { average_rating: 5, review_count: 10 },
    { average_rating: 3, review_count: 0 }
  ], { platformAverageRating: 4 });
  assert.equal(scores[1].recommendationFactors.ratingScore, 0.8);
});

test("equal visiting charges share the full visiting score and missing charge is not free", () => {
  const scores = calculateRecommendationScores([
    { visiting_charge: 25 },
    { visiting_charge: 25 },
    { visiting_charge: null }
  ]);
  assert.equal(scores[0].recommendationFactors.visitingScore, 1);
  assert.equal(scores[1].recommendationFactors.visitingScore, 1);
  assert.equal(scores[2].recommendationFactors.visitingScore, 0);
});

test("missing rating and experience data produce safe finite scores", () => {
  const [score] = calculateRecommendationScores([{}]);
  assert.equal(Number.isFinite(score.recommendationScore), true);
  assert.equal(score.recommendationFactors.experienceScore, 0);
});

test("empty recommendations remain empty", () => {
  assert.deepEqual(rankWorkers([]), []);
});

test("ranking follows the configured weighted formula and options", () => {
  const [score] = calculateRecommendationScores([
    { average_rating: 5, review_count: 5, experience_years: 15, visiting_charge: 10 }
  ], { platformAverageRating: 3, weights: { rating: 0.5, experience: 0.3, visitingCharge: 0.2 } });
  const expectedBayesian = ((5 / 10) * 5) + ((5 / 10) * 3);
  assert.equal(score.recommendationFactors.ratingScore, expectedBayesian / 5);
  assert.equal(score.recommendationScore, 0.5 * 0.8 + 0.3 + 0.2);
});

test("eligibility filters approved status, service category, prices and location before ranking", () => {
  const workers = [
    {
      id: "approved", verification_status: "approved", service_radius_km: 10,
      areas: [{ city: "Mathura" }],
      services: [{ id: "service", category_id: "plumbing", price: 100 }]
    },
    {
      id: "pending", verification_status: "pending", service_radius_km: 10,
      areas: [{ city: "Mathura" }],
      services: [{ id: "pending-service", category_id: "plumbing", price: 100 }]
    }
  ];
  const eligible = getEligibleWorkers(workers, {
    location: { city: "Mathura" },
    filters: { categoryId: "plumbing", minPrice: "50", maxPrice: "150" }
  });
  assert.deepEqual(eligible.map((worker) => worker.id), ["approved"]);
});

test("customer availability filter excludes unavailable workers", () => {
  const eligible = getEligibleWorkers([{
    id: "offline", verification_status: "approved", availability_status: "offline",
    service_radius_km: 10, areas: [{ city: "Mathura" }],
    services: [{ id: "service", category_id: "plumbing", price: 100 }]
  }], {
    location: { city: "Mathura" },
    filters: { categoryId: "plumbing", availability: "available" }
  });
  assert.deepEqual(eligible, []);
});

test("worker service radius excludes otherwise matching locations", () => {
  const [worker] = getEligibleWorkers([{
    id: "nearby", verification_status: "approved", service_radius_km: 1,
    areas: [{ latitude: 27.5, longitude: 77.7 }],
    services: [{ id: "service", category_id: "cleaning", price: 100 }]
  }], {
    location: { latitude: 27.6, longitude: 77.7 },
    filters: { categoryId: "cleaning", distanceRadiusKm: 50 }
  });
  assert.equal(worker, undefined);
});

test("multiple matching services and service areas still produce one worker card", () => {
  const eligible = getEligibleWorkers([{
    id: "single-worker",
    verification_status: "approved",
    service_radius_km: 20,
    areas: [
      { city: "Mathura", locality: "Vrindavan" },
      { city: "Mathura", locality: "Chhata" }
    ],
    services: [
      { id: "plumbing-a", category_id: "plumbing", price: 100 },
      { id: "plumbing-b", category_id: "plumbing", price: 120 }
    ]
  }], {
    location: { city: "Mathura" },
    filters: { categoryId: "plumbing" }
  });
  assert.equal(eligible.length, 1);
  assert.equal(eligible[0].id, "single-worker");
});
