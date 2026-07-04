const db = require('./db');

function recalcDriverRating(driverId) {
  const reviews = db.get('reviews').filter({ driverId }).value();
  if (reviews.length === 0) return;
  const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
  db.get('drivers').find({ id: driverId }).assign({ rating: Math.round(avg * 10) / 10 }).write();
}

module.exports = { recalcDriverRating };
