# BMSIT and Yelahanka map

The default starting point is near the BMSIT entrance on Doddaballapur Road in Avalahalli, Yelahanka, Bengaluru. The [college address](https://bmsit.ac.in/contact-details.php) identifies the area. The fictional campus listing is for a classroom exercise and has no affiliation with the institute. Drivers need actual permission before parking anywhere.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The transformed road, water and campus boundary dataset in `static/yelahanka.json` uses the same license. Its source timestamp is included in the file. The [Overpass API](https://overpass-api.de/) extract used the following query.

```
[out:json][timeout:40];
(way[highway](13.088,77.535,13.158,77.616);
 way[natural=water](13.088,77.535,13.158,77.616);
 way[amenity~"college|university|parking"](13.125,77.558,13.141,77.580);
 node[place](13.088,77.535,13.158,77.616););
out tags geom qt;
```

The offline map retains roads, water and the campus outline. Each feature stores class, name, one-way flag, access flag and coordinate pairs. Leaflet draws canvas tiles with a green campus area. Near me asks for device location permission. The map uses online OSM tiles for locations outside the local extract. The online layer can also be selected manually.

A* searches the connected road graph using straight-line distance as its heuristic. Dotted connectors indicate gaps from pins to nearby road nodes. The preview excludes several non-motorable road classes and observes mapped one-way flags. It can miss access restrictions, turns, traffic or closures. Google Maps opens separately with the destination coordinates.
