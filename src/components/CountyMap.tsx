"use client";

import { useEffect, useMemo } from "react";
import { MapContainer, ZoomControl, useMap } from "react-leaflet";
import L, { type Layer, type PathOptions } from "leaflet";
import type { CountyFeature, CountySummary } from "@/lib/data";

type Props = {
  features: CountyFeature[];
  counties: CountySummary[];
  selectedCounty: string;
  metric: "fatal_crashes" | "fatalities";
  onSelectCounty: (fips: string) => void;
};

function colorFor(value: number, quantiles: number[]) {
  if (value <= 0) return "#e8eef0";
  if (value <= quantiles[0]) return "#c6ded9";
  if (value <= quantiles[1]) return "#89b9ad";
  if (value <= quantiles[2]) return "#4e948a";
  return "#176c68";
}

function CountyLayer({ features, counties, selectedCounty, metric, onSelectCounty }: Props) {
  const map = useMap();
  const values = useMemo(() => {
    const entries = counties.map((county) => county[metric]).filter((value) => value > 0).sort((a, b) => a - b);
    if (!entries.length) return [0, 0, 0];
    return [0.25, 0.5, 0.75].map((p) => entries[Math.min(entries.length - 1, Math.floor((entries.length - 1) * p))]);
  }, [counties, metric]);

  useEffect(() => {
    const layer = L.geoJSON({ type: "FeatureCollection", features } as GeoJSON.FeatureCollection, {
      style: (feature): PathOptions => {
        const fips = String(feature?.properties?.GEOID ?? "");
        const county = counties.find((item) => item.county_fips === fips);
        const value = county?.[metric] ?? 0;
        const isSelected = selectedCounty === fips;
        return {
          color: isSelected ? "#a75f24" : "#ffffff",
          weight: isSelected ? 3.5 : 1,
          opacity: 1,
          fillColor: colorFor(value, values),
          fillOpacity: isSelected ? 1 : county && county.fatal_crashes > 0 ? 0.94 : 0.78,
        };
      },
      onEachFeature: (feature, featureLayer: Layer) => {
        const fips = String(feature.properties?.GEOID ?? "");
        const county = counties.find((item) => item.county_fips === fips);
        const name = String(feature.properties?.NAME ?? county?.county_name ?? "County");
        const crashes = county?.fatal_crashes ?? 0;
        const fatalities = county?.fatalities ?? 0;
        featureLayer.bindTooltip(
          `<strong>${name} County</strong><br>${crashes.toLocaleString()} fatal crashes<br>${fatalities.toLocaleString()} fatalities`,
          { sticky: true, direction: "top", opacity: 0.98 },
        );
        featureLayer.on({
          click: () => onSelectCounty(fips),
          mouseover: (event) => {
            event.target.setStyle({ weight: fips === selectedCounty ? 4 : 2.4, color: fips === selectedCounty ? "#a75f24" : "#254d58", fillOpacity: 1 });
            event.target.bringToFront();
          },
          mouseout: (event) => layer.resetStyle(event.target),
        });
      },
    }).addTo(map);

    map.fitBounds(layer.getBounds(), { padding: [14, 14] });
    return () => { layer.remove(); };
  }, [map, features, counties, selectedCounty, metric, onSelectCounty, values]);

  return null;
}

export default function CountyMap(props: Props) {
  return (
    <MapContainer
      center={[32.65, -83.45]}
      zoom={6}
      minZoom={5}
      maxZoom={9}
      scrollWheelZoom={false}
      zoomControl={false}
      className="county-map"
      aria-label="Interactive choropleth map of fatal crashes by Georgia county"
    >
      <ZoomControl position="bottomright" />
      <CountyLayer {...props} />
    </MapContainer>
  );
}
