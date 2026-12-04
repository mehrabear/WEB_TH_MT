// flag: stops sending 2 request at once
let busy = false;

const form = document.getElementById("search-form");
const input = document.getElementById("city");
const searchBtn = document.getElementById("search-btn");
const messageBox = document.getElementById("message");
const choicesBox = document.getElementById("choices");
const weatherBox = document.getElementById("weather");
const currentBox = document.getElementById("current");
const forecastBox = document.getElementById("forecast");
const unitBtn = document.getElementById("unit-toggle");
const recentsBox = document.getElementById("recents");

const MAX_RECENTS = 5;
const CACHE_MAX_AGE_MIN = 30;

let unit = readStore("unit", "C");

// Show a message(error/info)
function showMessage(text, type = "info") {
  messageBox.textContent = text;
  messageBox.className = type;
  messageBox.hidden = false;
}

// Hide the current message
function clearMessage() {
  messageBox.hidden = true;
  messageBox.textContent = "";
}

// Disable the search button while waiting for a response
function setBusy(value) {
  busy = value;
  searchBtn.disabled = value;
}


// Look up a city name
async function findCities(name) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=fa`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("geocoding failed");
  const data = await response.json();
  return data.results || []; 
}

// Load the weather of one city 
async function loadCity(place) {
  if (busy) return;
  setBusy(true);
  clearMessage();
  choicesBox.hidden = true;
  const key = cacheKey(place);
  const cached = readStore(key, null);
  const ageMin = cached ? (Date.now() - cached.savedAt) / 60000 : Infinity;

  try {
    if (cached && ageMin < CACHE_MAX_AGE_MIN) {
      const mins = Math.floor(ageMin);
      const when = mins < 1 ? "کمتر از یک دقیقه" : `${fa(mins)} دقیقه`;
      shown = { place, data: cached.data, note: `این داده از حافظه موقت آمده و ${when} پیش گرفته شده است.` };
    } else {
      const data = await fetchForecast(place);
      writeStore(key, { savedAt: Date.now(), data });
      shown = { place, data, note: "" };
    }
    render();
    addRecent(place);
    } catch (e) {
    if (cached) {
      shown = {
        place,
        data: cached.data,
        note: `داده ی قدیمی: ${fa(Math.floor(ageMin))} دقیقه پیش گرفته شده است.`,
        stale: true,
      };
      render();
      showMessage("اتصال به سرویس ممکن نشد؛ داده ی قدیمی نمایش داده شد.", "error");
    } else {
      showMessage("دریافت وضعیت هوا ممکن نشد. اینترنت خود را بررسی کنید.", "error");
    }
  } finally {
    setBusy(false);
  }
}


function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Show the found cities buttons
function showChoices(places) {
  choicesBox.replaceChildren(
    ...places.map((place) => {
      const item = el("li");
      const btn = el("button", "", [place.name, place.admin1, place.country].filter(Boolean).join("، "));
      btn.type = "button";
      btn.addEventListener("click", () => loadCity(place));
      item.append(btn);
      return item;
    })
  );
  choicesBox.hidden = false;
}


// Handle the search 
async function handleSearch(event) {
  event.preventDefault(); 
  if (busy) return;
  const name = input.value.trim();
  choicesBox.hidden = true;
  if (!name) {
    showMessage("لطفاً نام یک شهر را وارد کنید.", "error");
    return;
  }
  setBusy(true);
  clearMessage();
  try {
    const places = await findCities(name);
    setBusy(false);
    if (places.length === 0) {
      showMessage("شهری با این نام پیدا نشد.", "error");
    } else if (places.length === 1) {
      loadCity(places[0]);
    } else {
      showMessage("چند شهر پیدا شد؛ یکی را انتخاب کنید.", "info");
      showChoices(places);
    }
  } catch (e) {
    setBusy(false);
    showMessage("جستجوی شهر ممکن نشد. اینترنت خود را بررسی کنید.", "error");
  }
}

form.addEventListener("submit", handleSearch);


// Map of weather codes 
const WEATHER_CODES = [
  { codes: [0], text: "صاف", icon: "☀️", night: "🌙" },
  { codes: [1, 2], text: "کمی ابری", icon: "🌤️", night: "☁️" },
  { codes: [3], text: "ابری", icon: "☁️" },
  { codes: [45, 48], text: "مه", icon: "🌫️" },
  { codes: [51, 53, 55, 56, 57], text: "نم نم باران", icon: "🌦️" },
  { codes: [61, 63, 65, 66, 67], text: "باران", icon: "🌧️" },
  { codes: [71, 73, 75, 77], text: "برف", icon: "❄️" },
  { codes: [80, 81, 82], text: "رگبار باران", icon: "🌧️" },
  { codes: [85, 86], text: "رگبار برف", icon: "🌨️" },
  { codes: [95, 96, 99], text: "رعد و برق", icon: "⛈️" },
];

// Find the description and icon for a weather code
function describeWeather(code, isDay) {
  const entry = WEATHER_CODES.find((item) => item.codes.includes(code));
  if (!entry) return { text: "نامشخص", icon: "❔" };
  return { text: entry.text, icon: !isDay && entry.night ? entry.night : entry.icon };
}

// Get current weather and 7 days
async function fetchForecast(place) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
    "&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
    "&timezone=auto&forecast_days=7";
  const response = await fetch(url);
  if (!response.ok) throw new Error("forecast failed");
  return response.json();
}


// The last loaded weather data
let shown = null;


function fa(n, digits = 0) {
  return Number(n).toLocaleString("fa-IR", { maximumFractionDigits: digits });
}

// Convert Celsius
function formatTemp(celsius, digits = 0) {
  const value = unit === "F" ? (celsius * 9) / 5 + 32 : celsius;
  return `${fa(value, digits)}°${unit}`;
}

// Draw the 7 small cards
function renderForecast(daily) {
  forecastBox.replaceChildren(
    ...daily.time.map((date, i) => {
      const w = describeWeather(daily.weather_code[i], true);
      const name = i === 0 ? "امروز" : new Date(date).toLocaleDateString("fa-IR", { weekday: "long" , timeZone: "UTC"});
      const card = el("div", "day-card");
      card.append(
        el("div", "name", name),
        el("div", "icon", w.icon),
        el("div", "", `${formatTemp(daily.temperature_2m_max[i])} / ${formatTemp(daily.temperature_2m_min[i])}`),
        el("div", "rain", `بارش: ${fa(daily.precipitation_probability_max[i])}٪`)
      );
      return card;
    })
  );
}

// Draw the big current weather card
function render() {
  if (!shown) return;
  const { place, data } = shown;
  const cur = data.current;
  const units = data.current_units;
  const weather = describeWeather(cur.weather_code, cur.is_day === 1);

  // Only a CSS class (day/night)
  currentBox.className = `current ${cur.is_day === 1 ? "day" : "night"}`;

  const details = el("div", "details");
  details.append(
    el("span", "", `دمای احساسی: ${formatTemp(cur.apparent_temperature, 1)}`),
    el("span", "", `رطوبت: ${fa(cur.relative_humidity_2m)}${units.relative_humidity_2m}`),
    el("span", "", `باد: ${fa(cur.wind_speed_10m, 1)} ${units.wind_speed_10m}`)
  );
  currentBox.replaceChildren(
    el("h2", "", [place.name, place.country].filter(Boolean).join("، ")),
    el("div", "temp", formatTemp(cur.temperature_2m, 1)),
    el("div", "desc", weather.text),
    el("div", "icon", weather.icon),
    details
  );
  if (shown.note) currentBox.append(el("div", shown.stale ? "note stale" : "note", shown.note));
  renderForecast(data.daily);
  weatherBox.hidden = false;
}

// Read a json value from local storage
function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}

// Write to localStorage 
function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    
  }
}

// Build cache key
function cacheKey(place) {
  return `wx:${Number(place.latitude).toFixed(2)},${Number(place.longitude).toFixed(2)}`;
}

// Write unit
function updateUnitButton() {
  unitBtn.textContent = unit === "C" ? "نمایش با فارنهایت" : "نمایش با سلسیوس";
}

// Switch between Celsius and Fahrenheit
function toggleUnit() {
  unit = unit === "C" ? "F" : "C";
  writeStore("unit", unit);
  updateUnitButton();
  render();
}

unitBtn.addEventListener("click", toggleUnit);
updateUnitButton();

// Draw button recent city
function renderRecents() {
  const list = readStore("recents", []);
  recentsBox.replaceChildren(
    ...list.map((place) => {
      const btn = el("button", "", place.name);
      btn.type = "button";
      btn.addEventListener("click", () => loadCity(place));
      return btn;
    })
  );
}

// Put a city at the front of the recent list
function addRecent(place) {
  const key = cacheKey(place);
  const list = readStore("recents", []).filter((p) => cacheKey(p) !== key);
  list.unshift({
    name: place.name,
    admin1: place.admin1,
    country: place.country,
    latitude: place.latitude,
    longitude: place.longitude,
  });
  writeStore("recents", list.slice(0, MAX_RECENTS));
  renderRecents();
}

renderRecents();