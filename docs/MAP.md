# ParkShare map

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The transformed road and water database in `static/manipal.json` is distributed under the same license. The file includes the source timestamp. The original extract was obtained through the [Overpass API](https://overpass-api.de/) using the following query.

```
[out:json][timeout:25];
(way[highway](13.315,74.725,13.375,74.813);
 way[natural=water](13.315,74.725,13.375,74.813););
out tags geom qt;
```

Each entry holds feature class, name, one-way flag, access flag and latitude/longitude pairs. The client draws streets in Leaflet canvas tiles and marks the fictional listings. Near me requests permission for the device's location. Without that permission the origin is Manipal centre. Owner listings save the coordinate the owner selects. Outside the extract the client loads online OSM tiles. An online layer is also selectable on the local map.

The route preview uses A* over connected coordinates with straight-line distance to the destination as its heuristic. Distances are approximate. Dotted connectors show gaps to the nearest mapped nodes. The preview excludes several non-motorable road classes and observes mapped one-way flags. It does not account for all access rules, turns, road closures or traffic. For navigation, the external Google Maps link opens the selected coordinates as a driving destination. No Google Maps key is required.

