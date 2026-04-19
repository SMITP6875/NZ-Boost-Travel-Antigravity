/**
 * NZ Boost Travel — Hotels Listing Page Logic
 */

document.addEventListener('DOMContentLoaded', async () => {
  const grid = document.getElementById('hotels-grid');
  const countEl = document.getElementById('hotel-count');
  const searchInput = document.getElementById('search-input');
  const locationFilter = document.getElementById('location-filter');
  const sortFilter = document.getElementById('sort-filter');

  let allHotels = [];

  // Check URL params for pre-filled filters
  const urlLocation = getUrlParam('location');
  if (urlLocation && locationFilter) {
    locationFilter.value = urlLocation;
  }

  // Fetch hotels
  try {
    const res = await fetch('/api/hotels');
    allHotels = await res.json();
    renderHotels(allHotels);
  } catch (err) {
    grid.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:60px 0;">Failed to load hotels. Please refresh.</p>';
    console.error(err);
  }

  // Event listeners
  if (searchInput) searchInput.addEventListener('input', applyFilters);
  if (locationFilter) locationFilter.addEventListener('change', applyFilters);
  if (sortFilter) sortFilter.addEventListener('change', applyFilters);

  function applyFilters() {
    let filtered = [...allHotels];

    // Search
    const searchTerm = searchInput.value.toLowerCase().trim();
    if (searchTerm) {
      filtered = filtered.filter(h =>
        h.name.toLowerCase().includes(searchTerm) ||
        h.location.toLowerCase().includes(searchTerm) ||
        h.description.toLowerCase().includes(searchTerm)
      );
    }

    // Location
    const loc = locationFilter.value;
    if (loc) {
      filtered = filtered.filter(h => h.location === loc);
    }

    // Sort
    const sort = sortFilter.value;
    if (sort === 'price-low') filtered.sort((a, b) => a.price - b.price);
    else if (sort === 'price-high') filtered.sort((a, b) => b.price - a.price);
    else if (sort === 'rating') filtered.sort((a, b) => b.rating - a.rating);

    renderHotels(filtered);
  }

  function renderHotels(hotels) {
    countEl.textContent = hotels.length;

    if (hotels.length === 0) {
      grid.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:60px 0;grid-column:1/-1;">No properties found matching your criteria.</p>';
      return;
    }

    grid.innerHTML = hotels.map(hotel => {
      if (hotel.isGroup) {
        return renderGroupCard(hotel);
      }
      return renderHotelCard(hotel);
    }).join('');
  }

  function renderHotelCard(hotel) {
    return `
      <div class="property-card">
        <div class="property-card__image">
          <img src="${hotel.images[0]}" alt="${escapeHtml(hotel.name)}" loading="lazy">
          <div class="property-card__rating">${starsHtml(hotel.rating)}</div>
          ${hotel.badge ? `<div class="property-card__badge"><span style="background:${hotel.badgeColor || 'var(--primary)'}">${hotel.badge}</span></div>` : ''}
          <div class="property-card__location-overlay">
            <span>
              <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0116 0z"/><circle cx="12" cy="10" r="3"/></svg>
              ${hotel.location}
            </span>
          </div>
        </div>
        <div class="property-card__body">
          <h3><a href="/hotel-details.html?id=${hotel.id}">${escapeHtml(hotel.name)}</a></h3>
          <p class="property-card__desc">${escapeHtml(hotel.shortDescription)}</p>
          <div class="property-card__amenities">
            ${hotel.amenities.slice(0, 3).map(a => `
              <span>${amenityIcon(a)} ${a}</span>
            `).join('')}
          </div>
          <div class="property-card__footer">
            <div class="property-card__price">
              <small>From</small>
              <strong>$${hotel.price} <span>/${hotel.priceLabel}</span></strong>
            </div>
            <a href="/hotel-details.html?id=${hotel.id}" class="btn-details">View Details →</a>
          </div>
        </div>
      </div>
    `;
  }

  function renderGroupCard(hotel) {
    return `
      <div class="property-card">
        <div class="property-card__image">
          <img src="${hotel.images[0]}" alt="${escapeHtml(hotel.name)}" loading="lazy">
          <div class="property-card__rating">${starsHtml(hotel.rating)}</div>
          <div class="property-card__badge">
            <span style="background:#ef4444;">★ ${hotel.rating}</span>
            <span style="background:var(--primary);">${hotel.badge}</span>
          </div>
          <div class="property-card__location-overlay">
            <span>
              <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0116 0z"/><circle cx="12" cy="10" r="3"/></svg>
              ${hotel.location}
            </span>
          </div>
        </div>
        <div class="property-card__body">
          <h3><a href="/hotel-details.html?id=${hotel.id}">${escapeHtml(hotel.name)}</a></h3>
          <p class="property-card__desc">${escapeHtml(hotel.shortDescription)}</p>
          <div class="property-card__footer">
            <div class="property-card__price">
              <small>From</small>
              <strong>$${hotel.price}</strong>
              <small>per night</small>
            </div>
            <a href="/hotel-details.html?id=${hotel.id}" class="btn-resorts">View Resorts ▾</a>
          </div>
        </div>
      </div>
    `;
  }
});
