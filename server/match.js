const db = require('./db');

// Very lightweight Uber-style auto matching:
// 1. Only consider active drivers of the required car type.
// 2. Prefer drivers whose registered service area matches the pickup/dropoff text.
// 3. Avoid a driver who already has a matched/confirmed/en_route order at the exact same date+time.
// 4. Among remaining candidates, pick the one with the fewest currently active (matched/confirmed/en_route) orders (simple load-balancing).
function autoMatchDriver({ carType, pickup, dropoff, rideDate, rideTime, excludeDriverIds = [] }) {
  const drivers = db.get('drivers').value().filter(
    (d) => d.carType === carType && d.status === 'active' && !excludeDriverIds.includes(d.id)
  );
  if (drivers.length === 0) return null;

  const orders = db.get('orders').value();
  const activeStatuses = ['matched', 'confirmed', 'en_route'];

  function isBusy(driverId) {
    return orders.some((o) => o.driverId === driverId && activeStatuses.includes(o.status) && o.rideDate === rideDate && o.rideTime === rideTime);
  }

  function loadOf(driverId) {
    return orders.filter((o) => o.driverId === driverId && activeStatuses.includes(o.status)).length;
  }

  const available = drivers.filter((d) => !isBusy(d.id));
  if (available.length === 0) return null;

  const text = `${pickup || ''} ${dropoff || ''}`;
  const areaMatches = available.filter((d) => d.serviceArea && text.includes(d.serviceArea));
  const pool = areaMatches.length > 0 ? areaMatches : available;

  pool.sort((a, b) => loadOf(a.id) - loadOf(b.id));
  return pool[0];
}

module.exports = { autoMatchDriver };
