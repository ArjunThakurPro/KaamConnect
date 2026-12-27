import { workerMatchesLocation } from "./nearby-worker-service.js";
import { getPlatformAverageRating, rankWorkers } from "../utils/worker-ranking.js";

export async function getWorkerDiscoveryData() {
  const { requireSupabase } = await import("../auth/session.js");
  const client = requireSupabase();
  const { data: workers, error: workersError } = await client
    .from("worker_public_discovery")
    .select("id,display_name,bio,experience_years,hourly_rate,visiting_charge,service_radius_km,availability_status,verification_status,average_rating,review_count")
    .eq("verification_status", "approved");
  if (workersError) throw workersError;
  if (!workers?.length) return [];

  const workerIds = workers.map((worker) => worker.id);
  const [servicesResult, areasResult] = await Promise.all([
    client.from("worker_services")
      .select("id,worker_id,price,category_id,service_categories(name)")
      .in("worker_id", workerIds),
    client.from("worker_service_areas")
      .select("worker_id,city,locality,pincode,latitude,longitude")
      .in("worker_id", workerIds)
  ]);
  if (servicesResult.error) throw servicesResult.error;
  if (areasResult.error) throw areasResult.error;

  const servicesByWorker = new Map();
  (servicesResult.data || []).forEach((service) => {
    if (!servicesByWorker.has(service.worker_id)) servicesByWorker.set(service.worker_id, []);
    servicesByWorker.get(service.worker_id).push(service);
  });
  const areasByWorker = new Map();
  (areasResult.data || []).forEach((area) => {
    if (!areasByWorker.has(area.worker_id)) areasByWorker.set(area.worker_id, []);
    areasByWorker.get(area.worker_id).push(area);
  });

  return workers.map((worker) => ({
    ...worker,
    services: servicesByWorker.get(worker.id) || [],
    areas: areasByWorker.get(worker.id) || []
  }));
}

export function getEligibleWorkers(workers, options = {}) {
  const filters = options.filters || {};
  const radius = Number(filters.distanceRadiusKm) || 50;
  const hasPriceFloor = filters.minPrice !== "" && filters.minPrice !== undefined && filters.minPrice !== null;
  const hasPriceCeiling = filters.maxPrice !== "" && filters.maxPrice !== undefined && filters.maxPrice !== null;
  const minimumPrice = hasPriceFloor ? Number(filters.minPrice) : 0;
  const maximumPrice = hasPriceCeiling ? Number(filters.maxPrice) : Infinity;

  return workers.flatMap((worker) => {
    if (worker.verification_status !== "approved") return [];
    if (filters.rating && Number(worker.average_rating || 0) < Number(filters.rating)) return [];
    if (filters.experience && Number(worker.experience_years || 0) < Number(filters.experience)) return [];
    if (filters.availability === "available" && worker.availability_status !== "available") return [];

    const matchingServices = (worker.services || []).filter((service) =>
      (!filters.categoryId || service.category_id === filters.categoryId) &&
      Number(service.price ?? worker.hourly_rate ?? 0) >= minimumPrice &&
      Number(service.price ?? worker.hourly_rate ?? 0) <= maximumPrice
    );
    if (!matchingServices.length) return [];

    const locationMatch = workerMatchesLocation(worker, options.location, radius);
    if (!locationMatch.matches) return [];

    return [{
      ...worker,
      selectedService: matchingServices[0],
      service_id: matchingServices[0].id,
      category_id: matchingServices[0].category_id,
      price: matchingServices[0].price,
      category_name: matchingServices[0].service_categories?.name,
      approximateDistanceKm: locationMatch.distance,
      matchType: locationMatch.matchType
    }];
  });
}

export async function getRecommendedWorkers(options = {}) {
  const discoveryWorkers = await getWorkerDiscoveryData();
  const eligibleWorkers = getEligibleWorkers(discoveryWorkers, options);
  const platformAverageRating = getPlatformAverageRating(
    discoveryWorkers,
    options.neutralPriorRating ?? 3
  );
  return rankWorkers(eligibleWorkers, { ...options, platformAverageRating }).slice(0, options.limit ?? 6);
}
