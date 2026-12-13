import React, { useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Circle,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { Navigation, MapPin, Crosshair } from 'lucide-react';
import type { Donation, Organization } from '../types/database';
import { haversineDistanceKm } from '../lib/matching';

// Fix default Leaflet marker icons in Vite builds
const createPinIcon = (hex: string) =>
  L.divIcon({
    className: 'shareaplate-map-pin',
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:${hex};border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });

const donorIcon = createPinIcon('#166534');
const ngoIcon = createPinIcon('#22C55E');
const donationIcon = createPinIcon('#F59E0B');
const userIcon = createPinIcon('#2563EB');

const ClickLocationHandler: React.FC<{
  onPick?: (lat: number, lng: number) => void;
}> = ({ onPick }) => {
  useMapEvents({
    click(e) {
      if (onPick) {
        onPick(
          Math.round(e.latlng.lat * 100000) / 100000,
          Math.round(e.latlng.lng * 100000) / 100000
        );
      }
    },
  });
  return null;
};

interface ShareAPlateMapProps {
  donations?: Donation[];
  organizations?: Organization[];
  radiusKm?: number;
  onRadiusChange?: (km: number) => void;
  userCoords?: { lat: number; lng: number } | null;
  onUserCoordsChange?: (coords: { lat: number; lng: number } | null) => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number | null; lng: number | null };
  onPickCoords?: (lat: number, lng: number) => void;
  heightClass?: string;
}

const RADIUS_OPTIONS = [2, 5, 10, 20, 50];

export const ShareAPlateMap: React.FC<ShareAPlateMapProps> = ({
  donations = [],
  organizations = [],
  radiusKm = 10,
  onRadiusChange,
  userCoords,
  onUserCoordsChange,
  pickerMode = false,
  pickedCoords,
  onPickCoords,
  heightClass = 'h-80',
}) => {
  const [geoStatus, setGeoStatus] = useState<string>('');
  const [manualLat, setManualLat] = useState<string>(
    pickedCoords?.lat != null ? String(pickedCoords.lat) : ''
  );
  const [manualLng, setManualLng] = useState<string>(
    pickedCoords?.lng != null ? String(pickedCoords.lng) : ''
  );

  const pinnedDonations = useMemo(
    () =>
      donations.filter((d) => {
        const lat = d.latitude ?? d.donor_org?.latitude;
        const lng = d.longitude ?? d.donor_org?.longitude;
        if (lat == null || lng == null) return false;
        if (userCoords && radiusKm) {
          return haversineDistanceKm(userCoords.lat, userCoords.lng, lat, lng) <= radiusKm;
        }
        return true;
      }),
    [donations, userCoords, radiusKm]
  );

  const pinnedOrgs = useMemo(
    () =>
      organizations.filter((o) => {
        if (o.latitude == null || o.longitude == null) return false;
        if (userCoords && radiusKm) {
          return (
            haversineDistanceKm(userCoords.lat, userCoords.lng, o.latitude, o.longitude) <=
            radiusKm
          );
        }
        return true;
      }),
    [organizations, userCoords, radiusKm]
  );

  // Neutral initial center when no coordinates exist yet
  const center: [number, number] = useMemo(() => {
    if (pickedCoords?.lat != null && pickedCoords?.lng != null) {
      return [pickedCoords.lat, pickedCoords.lng];
    }
    if (userCoords) {
      return [userCoords.lat, userCoords.lng];
    }
    const firstDon = pinnedDonations[0];
    if (firstDon) {
      const lat = firstDon.latitude ?? firstDon.donor_org?.latitude;
      const lng = firstDon.longitude ?? firstDon.donor_org?.longitude;
      if (lat != null && lng != null) return [lat, lng];
    }
    const firstOrg = pinnedOrgs[0];
    if (firstOrg && firstOrg.latitude != null && firstOrg.longitude != null) {
      return [firstOrg.latitude, firstOrg.longitude];
    }
    return [20.5937, 78.9629];
  }, [pickedCoords, userCoords, pinnedDonations, pinnedOrgs]);

  const requestGeolocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Browser geolocation is unavailable. Enter coordinates manually or click the map.');
      return;
    }
    setGeoStatus('Requesting location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 100000) / 100000;
        const lng = Math.round(pos.coords.longitude * 100000) / 100000;
        setGeoStatus(`Using current location (${lat}, ${lng})`);
        setManualLat(String(lat));
        setManualLng(String(lng));
        onUserCoordsChange?.({ lat, lng });
        onPickCoords?.(lat, lng);
      },
      () => {
        setGeoStatus(
          'Location permission declined. You can continue normally using manual coordinates or map clicks.'
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const applyManualCoords = () => {
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setGeoStatus('Enter valid latitude (-90 to 90) and longitude (-180 to 180).');
      return;
    }
    setGeoStatus(`Coordinates set to (${lat}, ${lng})`);
    onUserCoordsChange?.({ lat, lng });
    onPickCoords?.(lat, lng);
  };

  const totalUnpinned =
    donations.filter((d) => (d.latitude ?? d.donor_org?.latitude) == null).length +
    organizations.filter((o) => o.latitude == null).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={requestGeolocation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-forest hover:bg-emerald-50 transition"
          >
            <Crosshair className="h-3.5 w-3.5" />
            Use my current location
          </button>

          {onRadiusChange && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
              <span className="px-2 text-[11px] font-medium text-brand-muted">Radius:</span>
              {RADIUS_OPTIONS.map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => onRadiusChange(km)}
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold transition ${
                    radiusKm === km
                      ? 'bg-brand-forest text-white'
                      : 'text-brand-muted hover:bg-slate-100'
                  }`}
                >
                  {km} km
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <input
            type="number"
            step="any"
            placeholder="Lat"
            value={manualLat}
            onChange={(e) => setManualLat(e.target.value)}
            className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs focus:border-brand-forest focus:outline-none"
            aria-label="Manual latitude"
          />
          <input
            type="number"
            step="any"
            placeholder="Lng"
            value={manualLng}
            onChange={(e) => setManualLng(e.target.value)}
            className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs focus:border-brand-forest focus:outline-none"
            aria-label="Manual longitude"
          />
          <button
            type="button"
            onClick={applyManualCoords}
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-brand-ink hover:bg-slate-200 transition"
          >
            Set Pin
          </button>
        </div>
      </div>

      {geoStatus && (
        <p className="text-xs text-brand-muted flex items-center gap-1.5">
          <Navigation className="h-3.5 w-3.5 text-brand-forest" />
          {geoStatus}
        </p>
      )}

      <div className={`relative w-full overflow-hidden rounded-xl border border-slate-200 ${heightClass}`}>
        <MapContainer
          center={center}
          zoom={pickedCoords?.lat != null || userCoords ? 12 : 4}
          className="h-full w-full"
          scrollWheelZoom={false}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {pickerMode && (
            <ClickLocationHandler
              onPick={(lat, lng) => {
                setManualLat(String(lat));
                setManualLng(String(lng));
                setGeoStatus(`Selected coordinates (${lat}, ${lng})`);
                onPickCoords?.(lat, lng);
              }}
            />
          )}

          {pickedCoords?.lat != null && pickedCoords?.lng != null && (
            <Marker position={[pickedCoords.lat, pickedCoords.lng]} icon={userIcon}>
              <Popup>Selected Location ({pickedCoords.lat}, {pickedCoords.lng})</Popup>
            </Marker>
          )}

          {userCoords && (
            <>
              <Marker position={[userCoords.lat, userCoords.lng]} icon={userIcon}>
                <Popup>Your Reference Location</Popup>
              </Marker>
              <Circle
                center={[userCoords.lat, userCoords.lng]}
                radius={radiusKm * 1000}
                pathOptions={{ color: '#166534', fillColor: '#22C55E', fillOpacity: 0.1 }}
              />
            </>
          )}

          {pinnedDonations.map((d) => {
            const lat = (d.latitude ?? d.donor_org?.latitude)!;
            const lng = (d.longitude ?? d.donor_org?.longitude)!;
            return (
              <Marker key={d.id} position={[lat, lng]} icon={donationIcon}>
                <Popup>
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-brand-ink">{d.title}</p>
                    <p>{d.available_quantity} {d.unit} available</p>
                    <p className="text-slate-600">{d.pickup_address}</p>
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {pinnedOrgs.map((o) => (
            <Marker
              key={o.id}
              position={[o.latitude!, o.longitude!]}
              icon={o.role === 'NGO' ? ngoIcon : donorIcon}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <p className="font-bold">{o.name}</p>
                  <p>{o.role} • {o.verification_status}</p>
                  <p className="text-slate-600">{o.address}, {o.city}</p>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-brand-muted">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-brand-forest" /> Donors
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-brand-fresh" /> NGOs
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-brand-orange" /> Available Donations
          </span>
        </div>
        {totalUnpinned > 0 && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-brand-orange" />
            {totalUnpinned} record(s) use address text without GPS pins (no fabricated coordinates).
          </span>
        )}
      </div>
    </div>
  );
};
