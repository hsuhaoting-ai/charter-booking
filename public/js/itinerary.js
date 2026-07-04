let selectedTags = ['nature', 'culture', 'food', 'family'];

function pickItems(pool, region, count, excludeIds, tagFilter) {
  let list = pool.filter((x) => x.region === region && !excludeIds.includes(x.id));
  if (tagFilter && tagFilter.length > 0) {
    const filtered = list.filter((x) => x.tags && x.tags.some((tag) => tagFilter.includes(tag)));
    if (filtered.length >= count) list = filtered;
  }
  return list.slice(0, count);
}

function name(item) { return CURRENT_LANG === 'zh-Hant' ? item.name_zh : item.name_en; }
function desc(item) { return CURRENT_LANG === 'zh-Hant' ? item.desc_zh : item.desc_en; }

function buildDay(region, usedAttractionIds, usedFoodIds, activeTags, wantFood) {
  const attractionTagFilter = activeTags.filter((t) => t !== 'food');
  const attractions = pickItems(ATTRACTIONS, region, 3, usedAttractionIds, attractionTagFilter);
  const foodCount = wantFood ? 2 : 0;
  const foods = pickItems(FOODS, region, foodCount, usedFoodIds, null);

  attractions.forEach((a) => usedAttractionIds.push(a.id));
  foods.forEach((f) => usedFoodIds.push(f.id));

  const timeline = [];
  const times = ['09:00', '11:30', '13:30', '15:30', '17:30'];
  const blocks = [];
  if (attractions[0]) blocks.push({ time: times[0], item: attractions[0], type: 'attraction' });
  if (foods[0]) blocks.push({ time: times[1], item: foods[0], type: 'food' });
  if (attractions[1]) blocks.push({ time: times[2], item: attractions[1], type: 'attraction' });
  if (attractions[2]) blocks.push({ time: times[3], item: attractions[2], type: 'attraction' });
  if (foods[1]) blocks.push({ time: times[4], item: foods[1], type: 'food' });

  return blocks;
}

function renderItinerary(region, days, activeTags) {
  const usedAttractionIds = [];
  const usedFoodIds = [];
  const dayPlans = [];
  for (let d = 1; d <= days; d++) {
    dayPlans.push(buildDay(region, usedAttractionIds, usedFoodIds, activeTags, activeTags.includes('food')));
  }

  const pickupCity = REGION_CITY_HINT[region];
  const html = dayPlans.map((blocks, idx) => `
    <div class="card mt-20">
      <h3>${t('itinerary_day_label').replace('{n}', idx + 1)}</h3>
      ${blocks.length === 0 ? `<p class="muted">${t('no_orders')}</p>` : blocks.map((b) => `
        <div style="display:flex; gap:14px; padding:10px 0; border-bottom:1px solid var(--border);">
          <div style="width:64px; font-weight:700; color:var(--primary-dark);">${b.time}</div>
          <div class="itinerary-icon">${ICONS[b.item.icon] || ''}</div>
          <div>
            <strong>${name(b.item)}</strong>
            <p class="muted" style="margin:4px 0 0; font-size:14px;">${desc(b.item)}</p>
          </div>
        </div>`).join('')}
      <p class="mt-20"><strong>${t('suggested_hours')}</strong>8 ${CURRENT_LANG === 'zh-Hant' ? '小時' : 'hours'}</p>
    </div>
  `).join('');

  document.getElementById('itineraryResult').innerHTML = html + `
    <div class="text-center mt-20">
      <a class="btn" href="/search.html?service=hourly&pickup=${encodeURIComponent(pickupCity)}&hours=8">${t('book_this_itinerary')}</a>
    </div>`;
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('#interestOptions .tag-option').forEach((el) => {
    el.addEventListener('click', () => {
      el.classList.toggle('active');
      selectedTags = Array.from(document.querySelectorAll('#interestOptions .tag-option.active')).map((e) => e.dataset.tag);
    });
  });

  document.getElementById('generateBtn').addEventListener('click', () => {
    const region = document.getElementById('regionSelect').value;
    const days = Number(document.getElementById('daysSelect').value);
    renderItinerary(region, days, selectedTags);
  });
});
