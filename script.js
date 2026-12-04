// flag: stops sending 2 request at once
let busy = false;

const form = document.getElementById("search-form");
const input = document.getElementById("city");
const searchBtn = document.getElementById("search-btn");
const messageBox = document.getElementById("message");
const choicesBox = document.getElementById("choices");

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

function loadCity(place) {
  showMessage(`پیدا شد: ${place.name}`, "info");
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