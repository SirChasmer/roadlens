"use client";

import { useCallback, useEffect, useRef } from "react";
import { GeoJSONSource, Map as MapLibreMap, NavigationControl, setWorkerUrl, type ExpressionSpecification, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { ExplorerMapCollection } from "@/lib/explorer-geo";

// MapLibre v6 is ESM-only; tell Next's bundler to emit the module worker as an asset.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

type Props = {
  collection: ExplorerMapCollection;
  maxCountyCrashes: number;
  selectedCounty: string | null;
  onSelectCounty: (fips: string) => void;
  onRenderedCount: (count: number) => void;
  onMapError: (message: string) => void;
};

// The count remains linear, but vertical scale is deliberately exaggerated so the
// differences are visible at statewide zoom; this is not a terrain elevation.
const HEIGHT_PER_CRASH_METERS = 90;

function mapBounds(collection: ExplorerMapCollection): [[number, number], [number, number]] {
  const bounds = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity };
  const visit = (value: unknown) => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === "number" && typeof value[1] === "number") {
      bounds.west = Math.min(bounds.west, value[0]);
      bounds.south = Math.min(bounds.south, value[1]);
      bounds.east = Math.max(bounds.east, value[0]);
      bounds.north = Math.max(bounds.north, value[1]);
      return;
    }
    value.forEach(visit);
  };
  collection.features.forEach((feature) => visit(feature.geometry.coordinates));
  if (!Number.isFinite(bounds.west + bounds.south + bounds.east + bounds.north)) {
    throw new Error("Georgia county boundaries have no valid coordinates.");
  }
  return [[bounds.west, bounds.south], [bounds.east, bounds.north]];
}

type ExtrusionLayer = Extract<StyleSpecification["layers"][number], { type: "fill-extrusion" }>;

function colorExpression(maximum: number): ExtrusionLayer["paint"] {
  const scale = Math.max(1, maximum);
  const progress = ["coalesce", ["feature-state", "transitionProgress"], 1];
  const previous = ["coalesce", ["feature-state", "previousCrashes"], ["get", "fatal_crashes"]];
  const count = ["+",
    ["*", previous, ["-", 1, progress]],
    ["*", ["get", "fatal_crashes"], progress],
  ] as unknown as ExpressionSpecification;
  return {
    "fill-extrusion-color": [
      "interpolate", ["linear"], count,
      0, "#d4e4e1",
      Math.min(5, scale), "#a7c9c3",
      Math.min(15, scale), "#70aaa2",
      Math.min(35, scale), "#3e817d",
      scale, "#174e55",
    ],
    "fill-extrusion-height": ["*", count, HEIGHT_PER_CRASH_METERS],
    "fill-extrusion-base": 0,
    "fill-extrusion-opacity": 0.91,
    "fill-extrusion-vertical-gradient": true,
  };
}

export default function Georgia3DMap({
  collection,
  maxCountyCrashes,
  selectedCounty,
  onSelectCounty,
  onRenderedCount,
  onMapError,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const boundsRef = useRef<[[number, number], [number, number]] | null>(null);
  const collectionRef = useRef(collection);
  const selectedRef = useRef(selectedCounty);
  const onSelectRef = useRef(onSelectCounty);
  const onRenderedCountRef = useRef(onRenderedCount);
  const onMapErrorRef = useRef(onMapError);
  const lastCountsRef = useRef(new Map(collection.features.map((feature) => [feature.properties.county_fips, feature.properties.fatal_crashes])));

  collectionRef.current = collection;
  selectedRef.current = selectedCounty;
  onSelectRef.current = onSelectCounty;
  onRenderedCountRef.current = onRenderedCount;
  onMapErrorRef.current = onMapError;

  useEffect(() => {
    if (!containerRef.current) return;
    let map: MapLibreMap;
    try {
      const initialCollection = collectionRef.current;
      boundsRef.current = mapBounds(initialCollection);
      const style: StyleSpecification = {
        version: 8,
        sources: {
          "georgia-counties": {
            type: "geojson",
            data: initialCollection as unknown as GeoJSON.FeatureCollection,
            promoteId: "GEOID",
          },
        },
        layers: [
          {
            id: "roadlens-background",
            type: "background",
            paint: { "background-color": "#eaf0ef" },
          },
          {
            id: "county-extrusions",
            type: "fill-extrusion",
            source: "georgia-counties",
            paint: colorExpression(maxCountyCrashes),
          },
          {
            id: "county-borders",
            type: "line",
            source: "georgia-counties",
            paint: { "line-color": "#f6fbfa", "line-width": 1.35, "line-opacity": 1 },
          },
          {
            id: "selected-county-outline",
            type: "line",
            source: "georgia-counties",
            filter: ["==", ["get", "county_fips"], selectedRef.current ?? ""],
            paint: { "line-color": "#d18b4d", "line-width": 3.2, "line-opacity": 1 },
          },
        ],
      };

      map = new MapLibreMap({
        container: containerRef.current,
        style,
        attributionControl: false,
        center: [-83.45, 32.65],
        zoom: 6.1,
        minZoom: 4.5,
        maxZoom: 11,
        pitch: 54,
        bearing: -8,
        maxPitch: 75,
        dragRotate: true,
        touchPitch: true,
        keyboard: true,
        renderWorldCopies: false,
        canvasContextAttributes: { antialias: true },
      });
      mapRef.current = map;
      map.addControl(new NavigationControl({ showCompass: true, showZoom: true, visualizePitch: true }), "top-right");
      map.getCanvas().setAttribute("aria-label", "Interactive 3D map of Georgia county fatal-crash counts");
      map.getCanvas().setAttribute("role", "img");

      map.once("load", () => {
        if (boundsRef.current) {
          map.fitBounds(boundsRef.current, { padding: 22, duration: 0 });
          map.setPitch(54);
          map.setBearing(-8);
        }
      });

      map.on("click", "county-extrusions", (event) => {
        const fips = event.features?.[0]?.properties?.county_fips;
        if (typeof fips === "string") onSelectRef.current(fips);
      });
      map.on("mouseenter", "county-extrusions", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "county-extrusions", () => { map.getCanvas().style.cursor = ""; });
      map.on("idle", () => {
        const rendered = map.queryRenderedFeatures({ layers: ["county-extrusions"] });
        const fips = new Set(rendered.map((feature) => String(feature.properties?.county_fips ?? "")));
        fips.delete("");
        onRenderedCountRef.current(fips.size);
      });
      map.on("error", (event) => {
        if (event.error) onMapErrorRef.current(`The 3D map could not render: ${event.error.message}`);
      });
    } catch (error) {
      onMapErrorRef.current(error instanceof Error ? error.message : "The 3D map could not be started.");
      return;
    }

    const container = containerRef.current;
    const resizeObserver = typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(() => map.resize());
    if (container && resizeObserver) resizeObserver.observe(container);
    const frame = requestAnimationFrame(() => map.resize());

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [maxCountyCrashes]);

  useEffect(() => {
    const source = mapRef.current?.getSource("georgia-counties");
    if (source instanceof GeoJSONSource) {
      source.setData(collection as unknown as GeoJSON.FeatureCollection);
      boundsRef.current = mapBounds(collection);
      const map = mapRef.current;
      if (!map) return;
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const features = collection.features;
      const previous = lastCountsRef.current;
      lastCountsRef.current = new Map(features.map((feature) => [feature.properties.county_fips, feature.properties.fatal_crashes]));
      let animationFrame = 0;
      let startedAt = 0;
      const applyProgress = (progress: number) => {
        for (const feature of features) {
          const id = feature.properties.county_fips;
          map.setFeatureState({ source: "georgia-counties", id }, {
            previousCrashes: previous.get(id) ?? feature.properties.fatal_crashes,
            transitionProgress: progress,
          });
        }
      };
      const animate = (now: number) => {
        if (!startedAt) startedAt = now;
        const progress = Math.min(1, (now - startedAt) / 420);
        applyProgress(progress);
        if (progress < 1) animationFrame = requestAnimationFrame(animate);
      };
      const update = () => {
        if (reduceMotion) {
          applyProgress(1);
          return;
        }
        animationFrame = requestAnimationFrame(animate);
      };
      map.once("idle", update);
      return () => {
        map.off("idle", update);
        cancelAnimationFrame(animationFrame);
      };
    }
  }, [collection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const updateSelection = () => map.setFilter("selected-county-outline", [
      "==", ["get", "county_fips"], selectedCounty ?? "",
    ]);
    if (map.isStyleLoaded()) {
      updateSelection();
      return;
    }
    map.once("load", updateSelection);
    return () => { map.off("load", updateSelection); };
  }, [selectedCounty]);

  const resetView = useCallback(() => {
    const map = mapRef.current;
    if (!map || !boundsRef.current) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.fitBounds(boundsRef.current, { padding: 22, duration: reduceMotion ? 0 : 650 });
    map.setPitch(54);
    map.setBearing(-8);
  }, []);

  return (
    <div className="explorer-map-shell">
      <div ref={containerRef} className="explorer-map" />
      <button className="map-reset-view" type="button" onClick={resetView}>Reset view</button>
      <p className="map-control-hint">Drag to rotate · Shift-drag to tilt · scroll to zoom</p>
    </div>
  );
}
