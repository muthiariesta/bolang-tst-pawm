// Kode cuaca WMO dari Open-Meteo (field `weather_code` di /weather) → label & ikon Ionicons.
// Bila kode tidak ada, perkiraan dari peluang hujan.
import { weatherIcon } from './format';

const WMO = [
  [[0], 'Cerah', 'sunny'],
  [[1], 'Cerah berawan', 'partly-sunny'],
  [[2], 'Berawan sebagian', 'partly-sunny'],
  [[3], 'Mendung', 'cloudy'],
  [[45, 48], 'Berkabut', 'cloudy'],
  [[51, 53, 55, 56, 57], 'Gerimis', 'rainy'],
  [[61, 63, 65, 66, 67], 'Hujan', 'rainy'],
  [[71, 73, 75, 77, 85, 86], 'Bersalju', 'snow'],
  [[80, 81, 82], 'Hujan lokal', 'rainy'],
  [[95, 96, 99], 'Hujan petir', 'thunderstorm'],
];

export function describeWeather(day) {
  const code = day?.weather_code;
  const hit = code != null ? WMO.find(([codes]) => codes.includes(Number(code))) : null;
  if (hit) return { label: hit[1], icon: hit[2] };
  const prob = day?.precipitation_probability;
  const icon = weatherIcon(prob).replace('-outline', '');
  const label = prob == null ? 'Belum diketahui' : prob >= 70 ? 'Kemungkinan hujan' : prob >= 40 ? 'Berawan' : prob >= 20 ? 'Cerah berawan' : 'Cerah';
  return { label, icon };
}
