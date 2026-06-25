const map = L.map('map').setView([39.0, 35.0], 6);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; OpenStreetMap'
}).addTo(map);

let marker;
let quakeLayer = L.layerGroup().addTo(map);

// 🌦 HAVA
async function getWeather(lat, lon) {
  const res = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`
  );
  const data = await res.json();
  return data.current_weather;
}

// 📍 KONUM
async function getLocationName(lat, lon) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`
  );
  const data = await res.json();
  return data.display_name || "Bilinmeyen konum";
}

// 🌋 DEPREM
async function getEarthquakes() {
  const res = await fetch(
    "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson"
  );
  const data = await res.json();
  return data.features;
}

// ⚠️ RİSK
function riskScore(weather, earthquakes, lat, lon) {
  let risk = 10;

  if (weather.temperature > 35) risk += 25;
  if (weather.temperature < -5) risk += 25;
  if (weather.windspeed > 40) risk += 20;

  earthquakes.forEach(eq => {
    const [eqLon, eqLat] = eq.geometry.coordinates;
    const mag = eq.properties.mag;

    const d = Math.sqrt(
      Math.pow(lat - eqLat, 2) + Math.pow(lon - eqLon, 2)
    );

    if (d < 2.5) risk += mag * 10;
  });

  return Math.min(Math.round(risk), 100);
}

// 🧠 GEOAI (PRO YORUM MOTORU)
function geoAI(risk, weather) {
  if (risk > 75)
    return "🚨 Yüksek risk: bu bölgede çevresel ve/veya sismik tehlike yüksek.";

  if (risk > 40)
    return "⚠️ Orta risk: değişken hava ve orta düzey doğal riskler mevcut.";

  return "✅ Düşük risk: stabil çevre koşulları, yaşamak için uygun.";
}

// 🎨 Renk
function riskColor(r) {
  if (r > 70) return "red";
  if (r > 40) return "orange";
  return "green";
}

// 🌋 DEPREM HARİTASI
// app.js içindeki loadQuakes fonksiyonunu bununla değiştir
async function loadQuakes() {
  quakeLayer.clearLayers();
  const data = await getEarthquakes();
  
  // Heatmap için veriyi [lat, lon, intensity] formatına çeviriyoruz
  const heatData = data.map(eq => {
    const [lon, lat] = eq.geometry.coordinates;
    const mag = eq.properties.mag;
    // Büyüklüğü (mag) yoğunluk (intensity) olarak kullanıyoruz
    return [lat, lon, mag * 2]; 
  });

  // Isı haritası katmanını oluştur ve haritaya ekle
  L.heatLayer(heatData, {
    radius: 25, 
    blur: 15, 
    maxZoom: 10,
    gradient: {0.4: 'green', 0.6: 'yellow', 1.0: 'red'} // Kırmızı-Yeşil skala
  }).addTo(quakeLayer);
}
// app.js içine eklenecek/Değiştirilecek kısım
async function geoAI(risk, weather, name) {
  const apiKey = ""; // Canlıda asla frontend'de tutma!
  
  const prompt = `${name} bölgesi için hava durumu sıcaklığı ${weather.temperature} derece ve rüzgar ${weather.windspeed} km/s. Hesaplanan doğal afet risk skorumuz 100 üzerinden ${risk}. Bana bu bölgede yaşamanın güvenliği hakkında 2 kısa cümlelik uzman bir coğrafi analiz yap.`;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: "gpt-3.5-turbo", // veya gpt-4
        messages: [{ role: "user", content: prompt }]
      })
    });

    const data = await response.json();
    return data.choices[0].message.content;
  } catch (error) {
    console.error("AI Hatası:", error);
    return "AI analizi şu an kullanılamıyor.";
  }
}
// 🔗 SHARE LINK
function createShareLink(lat, lon) {
  return `${window.location.origin}?lat=${lat}&lon=${lon}`;
}

// 📊 URL'DEN KONUM AÇ
function loadFromURL() {
  const params = new URLSearchParams(window.location.search);
  const lat = params.get("lat");
  const lon = params.get("lon");

  if (lat && lon) {
    map.setView([lat, lon], 8);
    L.marker([lat, lon]).addTo(map);
  }
}

// 🔔 BASİT ALARM
function checkAlarm(risk) {
  if (risk > 80) {
    alert("🚨 YÜKSEK RİSK ALANI!");
  }
}

// 📍 CLICK EVENT (FINAL)
map.on('click', async (e) => {
  const lat = e.latlng.lat;
  const lon = e.latlng.lng;

  if (marker) map.removeLayer(marker);
  marker = L.marker([lat, lon]).addTo(map);

  document.getElementById("info").innerHTML = "⏳ GeoAI analiz yapıyor...";

  const [weather, name, earthquakes] = await Promise.all([
    getWeather(lat, lon),
    getLocationName(lat, lon),
    getEarthquakes()
  ]);

  const risk = riskScore(weather, earthquakes, lat, lon);
  const ai = geoAI(risk, weather);

  checkAlarm(risk);

  const share = createShareLink(lat, lon);

  document.getElementById("info").innerHTML = `
    <h2>📍 ${name}</h2>

    <h3>🌦 Hava</h3>
    <p>🌡 ${weather.temperature}°C</p>
    <p>💨 ${weather.windspeed} km/h</p>

    <h3>⚠️ Risk</h3>
    <p style="color:${riskColor(risk)}; font-size:22px;">
      <b>${risk}/100</b>
    </p>

    <h3>🧠 GeoAI</h3>
    <p>${ai}</p>

    <h3>🔗 Paylaş</h3>
    <p><a href="${share}" target="_blank">Bu konumu aç</a></p>

    <hr>
    <p>🌍 GeoAI NEXT LEVEL aktif</p>
  `;
});

// 🚀 BAŞLANGIÇ
loadQuakes();
loadFromURL();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js')
    .then(() => console.log("PWA Service Worker Aktif!"));
}