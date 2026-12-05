"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import type { Item } from "@/lib/types";

/**
 * A free OpenStreetMap map (dark CARTO tiles). Only the coordinates are stored by Stashly;
 * map tiles load live from the tile server, nothing is copied.
 */
export default function PlacesMap({
  places,
  selectedId,
  onSelect,
}: {
  places: Item[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([20, 100], 2);
    L.tileLayer("https://{s}.basemap.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
      maxZoom: 19,
      subdomains: "abcd",
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const pts = places.filter((p) => p.lat !== null && p.lng !== null);
    for (const p of pts) {
      const selected = p.id === selectedId;
      L.circleMarker([p.lat!, p.lng!], {
        radius: selected ? 10 : 7,
        color: "#000",
        weight: 2,
        fillColor: selected ? "#34D399" : "#F5F5F5",
        fillOpacity: 1,
      })
        .bindTooltip(p.title, { direction: "top", offset: [0, -8] })
        .on("click", () => onSelect(p.id))
        .addTo(g);
    }
    if (pts.length === 1) m.setView([pts[0].lat!, pts[0].lng!], 15);
    else if (pts.length > 1) m.fitBounds(L.latLngBounds(pts.map((p) => [p.lat!, p.lng!] as [number, number])), { padding: [40, 40], maxZoom: 15 });
  }, [places, selectedId, onSelect]);

  useEffect(() => {
    const sel = places.find((p) => p.id === selectedId);
    if (sel?.lat != null && sel.lng != null) map.current?.panTo([sel.lat, sel.lng]);
  }, [selectedId, places]);

  return <div ref={el} className="h-full w-full" role="region" aria-label="Map of saved places" />;
}
