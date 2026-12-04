// ==========================================
// STATE & CONFIGURATION
// ==========================================
let currentUnit = 'C'; // 'C' or 'F'
let currentWeatherData = null;
let currentLocation = {
    name: 'Contai',
    country: 'West Bengal, India',
    lat: 21.7792,
    lon: 87.7446
};

// Initialize Lucide icons and load initial weather on page load
document.addEventListener('DOMContentLoaded', () => {
    lucide.createIcons();
    detectUserLocation(currentLocation);
});

// ==========================================
// TOAST NOTIFICATION HELPER
// ==========================================
let toastTimeout;
function showToast(message) {
    const toastBox = document.getElementById('toast-box');
    const toastMsg = document.getElementById('toast-message');
    toastMsg.textContent = message;
    toastBox.classList.remove('translate-y-20', 'opacity-0');

    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        toastBox.classList.add('translate-y-20', 'opacity-0');
    }, 3500);
}

// ==========================================
// UNIT CONVERSION (°C / °F)
// ==========================================
function setUnit(unit) {
    if (currentUnit === unit) return;
    currentUnit = unit;

    const activeClasses = ['bg-sky-500', 'text-white', 'shadow'];
    const inactiveClasses = ['text-slate-400', 'hover:text-white'];

    ['unit-c', 'unit-c-mobile'].forEach(id => {
        const btn = document.getElementById(id);
        if (unit === 'C') {
            btn.classList.add(...activeClasses);
            btn.classList.remove(...inactiveClasses);
        } else {
            btn.classList.remove(...activeClasses);
            btn.classList.add(...inactiveClasses);
        }
    });

    ['unit-f', 'unit-f-mobile'].forEach(id => {
        const btn = document.getElementById(id);
        if (unit === 'F') {
            btn.classList.add(...activeClasses);
            btn.classList.remove(...inactiveClasses);
        } else {
            btn.classList.remove(...activeClasses);
            btn.classList.add(...inactiveClasses);
        }
    });

    if (currentWeatherData) {
        renderWeatherUI(currentWeatherData);
    }
}

function formatTemp(celsius) {
    if (celsius === null || celsius === undefined) return '--';
    const val = currentUnit === 'C' ? celsius : (celsius * 9 / 5) + 32;
    return Math.round(val);
}

// ==========================================
// CITY SEARCH & AUTOCOMPLETE (GEOCODING API)
// ==========================================
const searchInput = document.getElementById('city-search-input');
const searchResultsBox = document.getElementById('search-results');
let searchDebounce;

searchInput.addEventListener('input', (e) => {
    const query = e.target.value.trim();
    clearTimeout(searchDebounce);

    if (query.length < 2) {
        searchResultsBox.classList.add('hidden');
        return;
    }

    searchDebounce = setTimeout(() => {
        searchCities(query);
    }, 300);
});

// Close dropdown when clicking outside
document.addEventListener('click', (e) => {
    if (!searchInput.contains(e.target) && !searchResultsBox.contains(e.target)) {
        searchResultsBox.classList.add('hidden');
    }
});

async function searchCities(query) {
    try {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`;
        const response = await fetch(url);
        const data = await response.json();

        if (!data.results || data.results.length === 0) {
            searchResultsBox.innerHTML = `
                <div class="px-4 py-3 text-sm text-slate-400 text-center">
                    No cities found matching "${query}"
                </div>
            `;
            searchResultsBox.classList.remove('hidden');
            return;
        }

        searchResultsBox.innerHTML = data.results.map(city => {
            const region = [city.admin1, city.country].filter(Boolean).join(', ');
            return `
                <button 
                    onclick="selectSearchResult('${city.name.replace(/'/g, "\\'")}', ${city.latitude}, ${city.longitude}, '${region.replace(/'/g, "\\'")}')"
                    class="w-full text-left px-4 py-3 hover:bg-sky-500/20 flex items-center justify-between transition border-b border-white/5 last:border-none"
                >
                    <div>
                        <p class="text-sm font-semibold text-white">${city.name}</p>
                        <p class="text-xs text-slate-400">${region}</p>
                    </div>
                    <span class="text-[11px] font-mono text-slate-500">${city.latitude.toFixed(2)}°, ${city.longitude.toFixed(2)}°</span>
                </button>
            `;
        }).join('');

        searchResultsBox.classList.remove('hidden');
    } catch (error) {
        console.error('City search error:', error);
    }
}

function selectSearchResult(name, lat, lon, region) {
    searchInput.value = '';
    searchResultsBox.classList.add('hidden');
    currentLocation = { name, country: region, lat, lon };
    fetchWeatherForLocation(currentLocation);
}

// ==========================================
// GEOLOCATION ("LOCATE ME")
// ==========================================
function detectUserLocation() {
    if (!navigator.geolocation) {
        showToast('Geolocation is not supported by your browser.');
        return;
    }

    showToast('Detecting your current location...');
    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;

            try {
                // Get location name using reverse geocoding
                const response = await fetch(
                    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`
                );

                const data = await response.json();

                const address = data.address || {};

                const locationName =
                    address.city ||
                    address.town ||
                    address.village ||
                    address.suburb ||
                    address.county ||
                    'Your Location';

                const country = address.country || '';

                currentLocation = {
                    name: locationName,
                    country: country,
                    lat,
                    lon
                };

                // Fetch weather using the location
                fetchWeatherForLocation(currentLocation);

            } catch (error) {
                console.error('Reverse geocoding error:', error);

                currentLocation = {
                    name: 'Your Location',
                    country: '',
                    lat,
                    lon
                };

                fetchWeatherForLocation(currentLocation);
            }
        },
        () => {
            showToast('Location permission denied. Please search for your city.');
        }
    );
}

// ==========================================
// FETCH LIVE WEATHER DATA (ATMOSLY ENGINE)
// ==========================================
async function fetchWeatherForLocation(loc) {
    const loadingEl = document.getElementById('loading-state');
    const contentEl = document.getElementById('weather-content');

    loadingEl.classList.remove('hidden');
    contentEl.classList.add('opacity-40');

    try {
        const apiUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m&hourly=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max&timezone=auto`;

        const response = await fetch(apiUrl);
        if (!response.ok) throw new Error('Weather API request failed');

        const data = await response.json();
        currentWeatherData = data;
        renderWeatherUI(data);
    } catch (error) {
        console.error('Error fetching weather:', error);
        showToast('Unable to load weather data. Please try again.');
    } finally {
        loadingEl.classList.add('hidden');
        contentEl.classList.remove('opacity-40');
    }
}

// ==========================================
// WEATHER CODE MAPPING (ICONS & DESCRIPTIONS)
// ==========================================
function getWeatherMeta(code, isDay = 1) {
    const map = {
        0: { label: 'Clear Sky', icon: isDay ? 'sun' : 'moon', color: isDay ? 'text-amber-400' : 'text-indigo-300' },
        1: { label: 'Mainly Clear', icon: isDay ? 'cloud-sun' : 'cloud-moon', color: 'text-sky-300' },
        2: { label: 'Partly Cloudy', icon: isDay ? 'cloud-sun' : 'cloud-moon', color: 'text-sky-300' },
        3: { label: 'Overcast', icon: 'cloud', color: 'text-slate-300' },
        45: { label: 'Foggy', icon: 'cloud-fog', color: 'text-slate-400' },
        48: { label: 'Depositing Rime Fog', icon: 'cloud-fog', color: 'text-slate-400' },
        51: { label: 'Light Drizzle', icon: 'cloud-drizzle', color: 'text-sky-400' },
        53: { label: 'Moderate Drizzle', icon: 'cloud-drizzle', color: 'text-sky-400' },
        55: { label: 'Dense Drizzle', icon: 'cloud-drizzle', color: 'text-sky-400' },
        61: { label: 'Slight Rain', icon: 'cloud-rain', color: 'text-blue-400' },
        63: { label: 'Moderate Rain', icon: 'cloud-rain', color: 'text-blue-400' },
        65: { label: 'Heavy Rain', icon: 'cloud-rain-wind', color: 'text-blue-500' },
        71: { label: 'Slight Snowfall', icon: 'snowflake', color: 'text-cyan-200' },
        73: { label: 'Moderate Snowfall', icon: 'snowflake', color: 'text-cyan-200' },
        75: { label: 'Heavy Snowfall', icon: 'snowflake', color: 'text-white' },
        80: { label: 'Rain Showers', icon: 'cloud-rain', color: 'text-sky-400' },
        81: { label: 'Heavy Showers', icon: 'cloud-rain-wind', color: 'text-blue-400' },
        82: { label: 'Violent Showers', icon: 'cloud-lightning', color: 'text-indigo-400' },
        95: { label: 'Thunderstorm', icon: 'cloud-lightning', color: 'text-amber-400' },
        96: { label: 'Thunderstorm & Hail', icon: 'cloud-lightning', color: 'text-amber-400' },
        99: { label: 'Severe Thunderstorm', icon: 'cloud-lightning', color: 'text-red-400' }
    };
    return map[code] || { label: 'Clear', icon: 'sun', color: 'text-sky-400' };
}

function getWindDirection(deg) {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(deg / 45) % 8];
}

// ==========================================
// RENDER UI COMPONENTS
// ==========================================
function renderWeatherUI(data) {
    const current = data.current;
    const daily = data.daily;
    const hourly = data.hourly;

    // Header Location & Time
    document.getElementById('city-name').textContent = currentLocation.name;
    document.getElementById('country-name').textContent = currentLocation.country;

    const now = new Date();
    document.getElementById('current-date').textContent = now.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
    document.getElementById('local-time').textContent = `Timezone: ${data.timezone_abbreviation || 'Local'}`;

    // Hero Temp & Icon
    const meta = getWeatherMeta(current.weather_code, current.is_day);
    document.getElementById('current-temp').textContent = formatTemp(current.temperature_2m);
    document.getElementById('current-unit').textContent = `°${currentUnit}`;
    document.getElementById('weather-condition').textContent = meta.label;

    const mainIconContainer = document.getElementById('main-weather-icon');
    mainIconContainer.innerHTML = `<i data-lucide="${meta.icon}" class="w-20 h-20 sm:w-24 sm:h-24 ${meta.color}"></i>`;

    // High / Low / Feels Like
    document.getElementById('temp-max').textContent = `${formatTemp(daily.temperature_2m_max[0])}°`;
    document.getElementById('temp-min').textContent = `${formatTemp(daily.temperature_2m_min[0])}°`;
    document.getElementById('feels-like').textContent = `${formatTemp(current.apparent_temperature)}°`;

    // Highlights Grid
    document.getElementById('humidity-val').textContent = `${current.relative_humidity_2m}%`;
    document.getElementById('humidity-desc').textContent = current.relative_humidity_2m > 75 ? 'High humidity' : current.relative_humidity_2m < 35 ? 'Dry air' : 'Comfortable';

    document.getElementById('wind-val').innerHTML = `${Math.round(current.wind_speed_10m)} <span class="text-sm font-normal text-slate-400">km/h</span>`;
    document.getElementById('wind-dir').textContent = `Direction: ${getWindDirection(current.wind_direction_10m)} (${current.wind_direction_10m}°)`;

    const uvMax = daily.uv_index_max[0];
    document.getElementById('uv-val').textContent = uvMax.toFixed(1);
    document.getElementById('uv-desc').textContent = uvMax >= 8 ? 'Very High' : uvMax >= 6 ? 'High' : uvMax >= 3 ? 'Moderate' : 'Low';

    document.getElementById('rain-val').textContent = `${daily.precipitation_probability_max[0] ?? 0}%`;
    document.getElementById('pressure-val').innerHTML = `${Math.round(current.surface_pressure)} <span class="text-sm font-normal text-slate-400">hPa</span>`;

    // Sunrise & Sunset formatting
    const formatTimeOnly = (isoStr) => {
        if (!isoStr) return '--:--';
        const timePart = isoStr.split('T')[1];
        return timePart || '--:--';
    };
    document.getElementById('sunrise-val').textContent = formatTimeOnly(daily.sunrise[0]);
    document.getElementById('sunset-val').textContent = formatTimeOnly(daily.sunset[0]);

    // Render Today's Hourly Forecast (Next 24 hours)
    const hourlyContainer = document.getElementById('hourly-container');
    const currentHourIndex = new Date().getHours();
    let hourlyHTML = '';

    for (let i = currentHourIndex; i < currentHourIndex + 24 && i < hourly.time.length; i++) {
        const timeLabel = i === currentHourIndex ? 'Now' : hourly.time[i].split('T')[1];
        const hMeta = getWeatherMeta(hourly.weather_code[i], hourly.is_day[i]);
        const hTemp = formatTemp(hourly.temperature_2m[i]);

        hourlyHTML += `
            <div class="shrink-0 w-20 bg-slate-900/50 border ${i === currentHourIndex ? 'border-sky-500/50 bg-sky-500/10' : 'border-white/5'} rounded-2xl p-3 flex flex-col items-center justify-between gap-2.5">
                <span class="text-xs font-medium ${i === currentHourIndex ? 'text-sky-300' : 'text-slate-400'}">${timeLabel}</span>
                <i data-lucide="${hMeta.icon}" class="w-6 h-6 ${hMeta.color}"></i>
                <span class="text-sm font-bold text-white">${hTemp}°</span>
            </div>
        `;
    }
    hourlyContainer.innerHTML = hourlyHTML;

    // Render 7-Day Weekly Forecast
    const weeklyContainer = document.getElementById('weekly-container');
    let weeklyHTML = '';

    for (let i = 0; i < daily.time.length; i++) {
        const dateObj = new Date(daily.time[i] + 'T00:00:00');
        const dayName = i === 0 ? 'Today' : dateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
        const dMeta = getWeatherMeta(daily.weather_code[i], 1);
        const maxT = formatTemp(daily.temperature_2m_max[i]);
        const minT = formatTemp(daily.temperature_2m_min[i]);
        const rainProb = daily.precipitation_probability_max[i] ?? 0;

        weeklyHTML += `
            <div class="py-3.5 flex items-center justify-between gap-4">
                <div class="w-32 sm:w-40">
                    <p class="text-sm font-semibold ${i === 0 ? 'text-sky-400' : 'text-white'}">${dayName}</p>
                </div>
                <div class="flex items-center gap-2.5 flex-1">
                    <i data-lucide="${dMeta.icon}" class="w-5 h-5 ${dMeta.color} shrink-0"></i>
                    <span class="text-xs sm:text-sm text-slate-300 truncate">${dMeta.label}</span>
                    ${rainProb > 15 ? `<span class="text-[11px] font-medium text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded-full">${rainProb}%</span>` : ''}
                </div>
                <div class="flex items-center gap-3 text-sm">
                    <span class="text-slate-400 w-8 text-right">${minT}°</span>
                    <div class="w-16 sm:w-24 h-1.5 bg-slate-800 rounded-full overflow-hidden hidden xs:block">
                        <div class="h-full bg-gradient-to-r from-sky-400 to-amber-400 rounded-full" style="width: 75%"></div>
                    </div>
                    <span class="font-bold text-white w-8 text-right">${maxT}°</span>
                </div>
            </div>
        `;
    }
    weeklyContainer.innerHTML = weeklyHTML;

    // Re-initialize newly injected Lucide icons
    lucide.createIcons();
}
