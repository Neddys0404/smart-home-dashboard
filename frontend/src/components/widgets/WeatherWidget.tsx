import Icon from '../ui/Icon';
import { weatherIconName } from '../../lib/api';
import type { Weather } from '../../lib/types';

// Full-width weather banner shown on the dashboard (Open-Meteo data).
export default function WeatherWidget({ weather }: { weather: NonNullable<Weather> }) {
  return <section className="weather-banner"><div className="weather-main"><div className="weather-sun"><Icon name={weatherIconName(weather.icon)} size={49} /><span /></div><div><span className="weather-location">{weather.location} <span>· Open-Meteo</span></span><div className="weather-temp">{Math.round(weather.temperature ?? 0)}°<span>{weather.description}</span></div><small>{weather.precipitation_probability != null ? `${weather.precipitation_probability}% chance of precipitation.` : 'Live weather data.'}</small></div></div>
    <div className="weather-stats"><div><Icon name="temp" /><span>Feels like<b>{Math.round(weather.feels_like ?? 0)}°C</b></span></div><div><Icon name="wind" /><span>Wind speed<b>{Math.round(weather.wind_speed ?? 0)} <small>km/h</small></b></span></div><div><Icon name="drop" /><span>Humidity<b>{Math.round(weather.humidity ?? 0)}<small>%</small></b></span></div></div>
    <div className="weather-high"><span>H: {Math.round(weather.high ?? 0)}° <span>L: {Math.round(weather.low ?? 0)}°</span></span><small>Updated {weather.updated_at ? new Date(weather.updated_at).toLocaleTimeString() : '—'}</small></div></section>;
}
