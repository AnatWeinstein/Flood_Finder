"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import mapboxgl from "mapbox-gl";
import { Device, STATUS_CONFIG, FloodStatus } from "@/types";
import { batteryPercent, timeAgo } from "@/lib/utils";

// Access token is set via env var
mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "";

interface FloodMapProps {
  devices: Device[];
  /** Center the map on this location on first load. */
  initialCenter?: [number, number]; // [lng, lat]
  initialZoom?: number;
  onDeviceClick?: (deviceId: string) => void;
}

export function FloodMap({
  devices,
  initialCenter = [-95.37, 29.76], // Houston default
  initialZoom = 14,
  onDeviceClick,
}: FloodMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<Map<string, mapboxgl.Marker>>(new Map());
  const popupRef = useRef<mapboxgl.Popup | null>(null);

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    const map = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/dark-v11",
      center: initialCenter,
      zoom: initialZoom,
      attributionControl: false,
      pitchWithRotate: false,
    });

    map.addControl(
      new mapboxgl.NavigationControl({ showCompass: false }),
      "top-right"
    );
    map.addControl(new mapboxgl.AttributionControl({ compact: true }));

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update markers when devices change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const existingIds = new Set(markersRef.current.keys());
    const currentIds = new Set(devices.map((d) => d.deviceId));

    // Remove markers for devices no longer present
    for (const id of existingIds) {
      if (!currentIds.has(id)) {
        markersRef.current.get(id)?.remove();
        markersRef.current.delete(id);
      }
    }

    // Add or update markers
    for (const device of devices) {
      if (!device.lat || !device.lng) continue; // skip unconfigured devices

      const existing = markersRef.current.get(device.deviceId);
      const color = STATUS_CONFIG[device.status].mapColor;

      if (existing) {
        // Update position and color
        existing.setLngLat([device.lng, device.lat]);
        const el = existing.getElement();
        const dot = el.querySelector(".marker-dot") as HTMLElement;
        const ring = el.querySelector(".marker-ring") as HTMLElement;
        if (dot) dot.style.backgroundColor = color;
        if (ring) ring.style.borderColor = color;
        // Update popup content if open
        const popup = existing.getPopup();
        if (popup?.isOpen()) {
          popup.setHTML(buildPopupHTML(device));
        }
      } else {
        // Create new marker
        const el = createMarkerElement(device.status);

        const popup = new mapboxgl.Popup({
          offset: 20,
          closeButton: true,
          maxWidth: "280px",
        }).setHTML(buildPopupHTML(device));

        const marker = new mapboxgl.Marker({ element: el })
          .setLngLat([device.lng, device.lat])
          .setPopup(popup)
          .addTo(map);

        el.addEventListener("click", () => {
          onDeviceClick?.(device.deviceId);
        });

        markersRef.current.set(device.deviceId, marker);
      }
    }
  }, [devices, onDeviceClick]);

  return (
    <div ref={mapContainer} className="w-full h-full rounded-xl overflow-hidden" />
  );
}

// ─── Create custom marker DOM element ────────────────────────────────────
function createMarkerElement(status: FloodStatus): HTMLElement {
  const color = STATUS_CONFIG[status].mapColor;
  const el = document.createElement("div");
  el.className = "flood-marker";
  el.style.cssText = `
    cursor: pointer;
    width: 32px;
    height: 32px;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
  `;

  // Outer pulsing ring (only for ALERT)
  const ring = document.createElement("div");
  ring.className = "marker-ring";
  ring.style.cssText = `
    position: absolute;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    border: 2px solid ${color};
    opacity: 0.4;
    ${status === "ALERT" ? "animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;" : ""}
  `;
  el.appendChild(ring);

  // Inner dot
  const dot = document.createElement("div");
  dot.className = "marker-dot";
  dot.style.cssText = `
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background-color: ${color};
    border: 2px solid #111827;
    box-shadow: 0 0 8px ${color}44;
    z-index: 1;
  `;
  el.appendChild(dot);

  return el;
}

// ─── Build popup HTML ────────────────────────────────────────────────────
function buildPopupHTML(device: Device): string {
  const statusConf = STATUS_CONFIG[device.status];
  const batt = batteryPercent(device.batteryV);
  const lastSeen = device.lastSeen ? timeAgo(device.lastSeen) : "never";

  return `
    <div style="padding: 14px 16px; font-family: 'DM Sans', sans-serif;">
      <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px;">
        <div style="width: 8px; height: 8px; border-radius: 50%; background: ${statusConf.color};"></div>
        <span style="font-size: 14px; font-weight: 600; color: #e5e7eb;">${device.name}</span>
      </div>
      <div style="font-size: 11px; color: #6b7280; font-family: 'JetBrains Mono', monospace; margin-bottom: 10px;">
        ${device.deviceId}
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px;">
        <div>
          <div style="color: #6b7280; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em;">Water Level</div>
          <div style="color: ${statusConf.color}; font-weight: 600; font-family: 'JetBrains Mono', monospace; margin-top: 2px;">
            ${device.waterLevelCm.toFixed(1)} cm
          </div>
        </div>
        <div>
          <div style="color: #6b7280; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em;">Battery</div>
          <div style="color: #d1d5db; font-family: 'JetBrains Mono', monospace; margin-top: 2px;">
            ${device.batteryV.toFixed(2)}V (${batt}%)
          </div>
        </div>
        <div>
          <div style="color: #6b7280; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em;">Status</div>
          <div style="color: ${statusConf.color}; font-weight: 600; margin-top: 2px;">
            ${statusConf.label}
          </div>
        </div>
        <div>
          <div style="color: #6b7280; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em;">Last Seen</div>
          <div style="color: #d1d5db; margin-top: 2px;">${lastSeen}</div>
        </div>
      </div>
      <a href="/device/${device.deviceId}"
         style="display: block; text-align: center; margin-top: 12px; padding: 6px; background: rgba(59,130,246,0.15); color: #60a5fa; border-radius: 6px; text-decoration: none; font-size: 12px; font-weight: 500;">
        View Details →
      </a>
    </div>
  `;
}
