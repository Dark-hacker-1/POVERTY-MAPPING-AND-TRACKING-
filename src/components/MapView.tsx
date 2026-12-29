import { useEffect, useState } from 'react';
import { GeoJSON, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { Feature, FeatureCollection } from 'geojson';
import 'leaflet/dist/leaflet.css';
import { Link } from 'react-router-dom';
import type { Issue, IssueStatus } from '../types';
import { issuePath } from '../lib/utils';
import {
  DISTRICT_ALIASES,
  MAP_PRESETS,
  STATE_ALIASES,
  placeMatches,
  type MapRegion,
} from '../lib/geo';

const marker = (color: string) =>
  L.divIcon({
    className: 'custom-pin',
    html: `<div style="width:16px;height:16px;border:3px solid white;border-radius:50%;background:${color};box-shadow:0 1px 8px #33415588"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });

const markerColors: Record<IssueStatus, string> = {
  RESOLVED: '#16a34a',
  IN_PROGRESS: '#f59e0b',
  CLAIMED: '#f59e0b',
  AWAITING_CITIZEN_CONFIRMATION: '#0284c7',
  OPEN: '#dc2626',
  REOPENED: '#dc2626',
  DISPUTED: '#e11d48',
};

const legend = [
  { label: 'Open / reopened', color: '#dc2626' },
  { label: 'In progress', color: '#f59e0b' },
  { label: 'Awaiting review', color: '#0284c7' },
  { label: 'Resolved', color: '#16a34a' },
];

function boundaryName(feature?: Feature) {
  const properties = feature?.properties as { name?: string; lgdName?: string } | null;
  return properties?.name || properties?.lgdName || '';
}

function MapViewport({ region }: { region: MapRegion }) {
  const map = useMap();

  useEffect(() => {
    map.fitBounds(MAP_PRESETS[region].bounds, { padding: [18, 18], animate: true });
  }, [map, region]);

  return null;
}

interface MapViewProps {
  issues: Issue[];
  region: MapRegion;
  selectedState?: string;
  selectedDistrict?: string;
  onStateSelect?: (state: string) => void;
  onDistrictSelect?: (district: string) => void;
}

export function MapView({
  issues,
  region,
  selectedState,
  selectedDistrict,
  onStateSelect,
  onDistrictSelect,
}: MapViewProps) {
  const [boundaries, setBoundaries] = useState<FeatureCollection | null>(null);
  const [boundaryError, setBoundaryError] = useState('');
  const mappedIssues = issues.filter((issue) =>
    Number.isFinite(issue.latitude) &&
    Number.isFinite(issue.longitude) &&
    Math.abs(issue.latitude) <= 90 &&
    Math.abs(issue.longitude) <= 180,
  );

  useEffect(() => {
    const controller = new AbortController();
    const file = region === 'india' ? 'india-states.geojson' : 'tamil-nadu-districts.geojson';
    setBoundaries(null);
    setBoundaryError('');

    fetch(`${import.meta.env.BASE_URL}data/${file}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Boundary data is unavailable.');
        return response.json() as Promise<FeatureCollection>;
      })
      .then((data) => setBoundaries(data))
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        setBoundaryError('Boundary outlines could not be loaded. The map and issue markers still work.');
      });

    return () => controller.abort();
  }, [region]);

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-soft">
      <div className="h-[520px] sm:h-[600px]">
        <MapContainer
          center={MAP_PRESETS[region].center}
          zoom={MAP_PRESETS[region].zoom}
          minZoom={4}
          maxZoom={18}
          scrollWheelZoom
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | Boundaries: <a href="https://github.com/ramSeraph/indian_admin_boundaries">LGD / CC0</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapViewport region={region} />
          {boundaries && (
            <GeoJSON
              key={`${region}-${selectedState || ''}-${selectedDistrict || ''}`}
              data={boundaries}
              style={(feature) => {
                const name = boundaryName(feature);
                const selected = region === 'india'
                  ? selectedState && placeMatches(name, selectedState, STATE_ALIASES[selectedState] || [])
                  : selectedDistrict && placeMatches(name, selectedDistrict, DISTRICT_ALIASES[selectedDistrict] || []);
                return {
                  color: selected ? '#d97706' : region === 'india' ? '#0f766e' : '#0d9488',
                  weight: selected ? 3 : 1,
                  opacity: 0.8,
                  fillColor: selected ? '#fbbf24' : region === 'india' ? '#99f6e4' : '#5eead4',
                  fillOpacity: selected ? 0.28 : 0.1,
                };
              }}
              onEachFeature={(feature, layer) => {
                const name = boundaryName(feature);
                if (!name) return;
                layer.bindTooltip(name, { sticky: true });
                layer.on('click', () => {
                  if (region === 'india') onStateSelect?.(name);
                  else onDistrictSelect?.(name);
                });
              }}
            />
          )}
          {mappedIssues.map((issue) => (
            <Marker
              key={issue.id}
              position={[issue.latitude, issue.longitude]}
              icon={marker(markerColors[issue.status] || markerColors.OPEN)}
            >
              <Popup>
                <div className="min-w-44">
                  <b>{issue.title}</b>
                  <p className="my-1 text-xs">{[issue.locality, issue.city, issue.district].filter(Boolean).join(', ')}</p>
                  <Link to={issuePath(issue)} className="text-xs font-semibold text-teal-700">Open issue details →</Link>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
          {legend.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
              {item.label}
            </span>
          ))}
        </div>
        <span className="text-xs font-semibold text-slate-500">{mappedIssues.length} mapped {mappedIssues.length === 1 ? 'report' : 'reports'}</span>
      </div>
      {boundaryError && <p className="border-t border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">{boundaryError}</p>}
    </div>
  );
}
