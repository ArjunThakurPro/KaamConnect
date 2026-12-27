export const RECOMMENDATION_WEIGHTS = Object.freeze({
  rating: 0.5,
  experience: 0.3,
  visitingCharge: 0.2
});

export const DEFAULT_RECOMMENDATION_CONFIG = Object.freeze({
  weights: RECOMMENDATION_WEIGHTS,
  priorReviewCount: 5,
  neutralPriorRating: 3,
  maxExperienceYears: 15
});

function numericValue(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function getPlatformAverageRating(workers, neutralPriorRating = 3) {
  let ratingTotal = 0;
  let reviewTotal = 0;
  workers.forEach((worker) => {
    const count = numericValue(worker.review_count);
    const rating = numericValue(worker.average_rating);
    if (count > 0 && rating !== null) {
      ratingTotal += rating * count;
      reviewTotal += count;
    }
  });
  return reviewTotal ? ratingTotal / reviewTotal : neutralPriorRating;
}

export function calculateRecommendationScores(workers, options = {}) {
  const config = {
    ...DEFAULT_RECOMMENDATION_CONFIG,
    ...options,
    weights: { ...DEFAULT_RECOMMENDATION_CONFIG.weights, ...(options.weights || {}) }
  };
  const charges = workers
    .map((worker) => numericValue(worker.visiting_charge))
    .filter((charge) => charge !== null);
  const minCharge = charges.length ? Math.min(...charges) : null;
  const maxCharge = charges.length ? Math.max(...charges) : null;
  const platformRating = options.platformAverageRating === undefined
    ? getPlatformAverageRating(workers, config.neutralPriorRating)
    : numericValue(options.platformAverageRating) ?? config.neutralPriorRating;

  return workers.map((worker) => {
    const reviewCount = Math.max(0, numericValue(worker.review_count) ?? 0);
    const rating = numericValue(worker.average_rating);
    const priorCount = Math.max(0, numericValue(config.priorReviewCount) ?? 0);
    const observedRating = rating === null ? platformRating : rating;
    const weightedRating = reviewCount + priorCount === 0
      ? platformRating
      : (reviewCount / (reviewCount + priorCount)) * observedRating +
        (priorCount / (reviewCount + priorCount)) * platformRating;
    const ratingScore = Math.max(0, Math.min(1, weightedRating / 5));
    const years = Math.max(0, numericValue(worker.experience_years) ?? 0);
    const maxExperience = Math.max(1, numericValue(config.maxExperienceYears) ?? 15);
    const experienceScore = Math.min(years / maxExperience, 1);
    const charge = numericValue(worker.visiting_charge);
    let visitingScore = 0;
    if (charge !== null && minCharge !== null && maxCharge !== null) {
      visitingScore = maxCharge === minCharge
        ? 1
        : 1 - ((charge - minCharge) / (maxCharge - minCharge));
    }
    const score =
      ratingScore * config.weights.rating +
      experienceScore * config.weights.experience +
      visitingScore * config.weights.visitingCharge;

    return {
      ...worker,
      recommendationScore: score,
      recommendationFactors: { ratingScore, experienceScore, visitingScore }
    };
  });
}

export function rankWorkers(workers, options = {}) {
  return calculateRecommendationScores(workers, options)
    .sort((first, second) => second.recommendationScore - first.recommendationScore);
}
