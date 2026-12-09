"""Trace shared marine boundaries once, preserving junctions and coastal endpoints."""
from collections import defaultdict
from shapely import line_merge, get_parts
from shapely.geometry import MultiLineString


def marine_boundaries(regions, width, points, channel):
    pairs = defaultdict(list)
    for i, first in enumerate(regions):
        if first < 0:
            continue
        x, y = points[i]
        east = i // width * width + (i + 1) % width
        for j, segment in [(east, [(x+1, y+1), (x+1, y-1)]),
                           (i+width, [(x-1, y-1), (x+1, y-1)])]:
            if j >= len(regions):
                continue
            second = regions[j]
            if second < 0 or first == second or channel in (first, second):
                continue
            pairs[tuple(sorted((first, second)))].append(segment)

    paths = []
    for segments in pairs.values():
        for line in get_parts(line_merge(MultiLineString(segments))):
            # Simplify alternating grid steps before rounding the remaining bends.
            paths.append(list(line.simplify(1.45).coords))
    # The western entrance and Dover Strait are narrower than the navigation grid.
    paths.extend([[(-5.72, 50.08), (-5.35, 49.48), (-5.14, 48.46)],
                  [(1.37, 51.16), (1.50, 51.04), (1.59, 50.87)]])
    return paths
