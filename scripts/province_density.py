"""Explicit gameplay density rules, independent of colonial ownership and city size."""
import json
from pathlib import Path
from shapely.geometry import Polygon
from shapely.ops import unary_union

RULES_PATH = Path(__file__).resolve().parents[1] / 'data/province_rules.json'

class ProvinceDensity:
    def __init__(self):
        self.rules = json.loads(RULES_PATH.read_text(encoding='utf-8'))
        self.masks = [(rule, unary_union([Polygon(points) for points in rule['polygons']]))
                      for rule in self.rules['areaMasks']]

    def classify(self, territory, state_geometry):
        for rule in self.rules['regions']:
            if (territory['key'] in rule.get('territoryKeys', [])
                    or territory['owner'] in rule.get('ownerIds', [])
                    or territory['core'] in rule.get('coreIds', [])):
                return self.result(rule)
        for rule, mask in self.masks:
            if rule.get('ownerIds') and territory['owner'] not in rule['ownerIds']:
                continue
            if not state_geometry.intersects(mask):
                continue
            share = state_geometry.intersection(mask).area / state_geometry.area
            if share >= self.rules['minimumAreaShare']:
                return self.result(rule)
        return dict(count=self.rules['defaultCount'], ruleId='standard', label='일반 지역')

    def result(self, rule):
        return dict(count=self.rules['reducedCount'], ruleId=rule['id'], label=rule['label'])
