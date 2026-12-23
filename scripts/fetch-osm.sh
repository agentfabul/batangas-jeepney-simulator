#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../data/osm-raw"
API=${OVERPASS_API:-https://overpass-api.de/api/interpreter}
BB="13.744,121.046,13.803,121.079"
PATHS='(relation(6990972);relation(10459010);)->.lipa;way(r.lipa)->.a;way[highway][ref~"(^|;)43[45](;|$)"](13.79,121.05,13.86,121.21)->.b;(.a;.b;)->.path;'
NEAR="around.path:550"
get() { curl -fsS -m 290 -A "osm-extract-script/1.0" --retry 3 --retry-delay 15 --retry-all-errors --data-urlencode "data=$2" "$API" -o "$1.tmp" && mv "$1.tmp" "$1" && echo "$1 $(wc -c < "$1")"; }
both() { local out="" part; for part in "$@"; do out+="$part($BB);$part($NEAR);"; done; echo "$out"; }
get roads.json "[out:json][timeout:280];$PATHS($(both 'way[highway~"^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian)(_link)?$"]'));out body geom;($(both 'node[highway~"^(crossing|traffic_signals)$"]'));out body;"
get buildings.json "[out:json][timeout:280][maxsize:1073741824];$PATHS($(both 'way[building]' 'way[natural=water]' 'way[waterway=river]' 'way[leisure~"park|pitch|garden"]' 'way[landuse~"grass|cemetery|farmland|forest|meadow"]' 'way[amenity~"school|university|place_of_worship|townhall|marketplace|fuel|hospital|bus_station"]' 'node[amenity~"place_of_worship|townhall|marketplace|fuel|hospital"][name]'));out body geom;"
get places.json "[out:json][timeout:280];$PATHS($(both 'nwr[shop][name]' 'nwr[amenity~"^(fast_food|restaurant|cafe|bank|pharmacy|fuel|cinema)$"][name]' 'nwr[tourism=hotel][name]' 'nwr[brand]' 'nwr[building][name~"SM |Robinsons|Walter|Hypermarket|Puregold|Mall|Plaza|Citimart|Nuciti",i]'));out body geom;"
get routes.json "[out:json][timeout:280];$PATHS relation(id:5391188,5267469,6990972,10459010)->.r;.r out body;(node(r.r);node[highway=bus_stop]($NEAR);node[public_transport=platform]($NEAR);node[place~\"^(town|village|quarter)$\"]($NEAR););out body;"
