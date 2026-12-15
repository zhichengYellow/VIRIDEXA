"""Compare five public records against the checked catalog and original NHM rows.
Reads only public GET responses. Does not publish or alter scientific records.
"""
import json
from pathlib import Path
from urllib.request import Request, urlopen

from check_showcase_names import ROOT, UI, digest
from source_botany import _traits


def verify(snapshot, read):
    matches = {}
    for item in snapshot['entries']:
        key = item['id']
        plant = read(key, '')
        evidence = read(key, '/sources')
        name = item['species']
        if (plant['id'], plant['scientificName'], plant['nameZh']) != (key, name, item['name']):
            raise ValueError(f'Catalog mismatch: {key}')
        if not any((n.get('name_text'), n.get('authority_taxon_id'), n.get('name_source_sha256'),
                    n.get('name_source_sheet'), n.get('name_source_row')) ==
                   (item['name'], item['code'], snapshot['colSha256'], item['sheet'], item['row'])
                   for n in evidence['names']):
            raise ValueError(f'Missing COL evidence: {key}')
        matches[name] = (item['wfo'], [r for r in evidence['records'] if r['pipeline'] == 'MORPHOLOGY'])
    checks = []
    for archive in ('efloras.flora_of_china.zip', 'combined.zip'):
        path = ROOT / 'data/raw/nhm_traits' / archive
        rows = {}
        for record in _traits(path, archive, 'resource.csv'):
            data = record['normalized']
            if not data or data['scientific_name'] not in matches:
                continue
            name = data['scientific_name']
            wfo, entries = matches[name]
            if data['wfo_reference'].split('/')[-1] != wfo or name in rows:
                raise ValueError(f'Conflicting WFO identity or duplicate row: {name}')
            found = [r for r in entries if r['locator'] == record['locator']]
            if len(found) != 1:
                raise ValueError(f'Ambiguous or missing locator: {name}')
            row = found[0]
            for field in ('source_namespace', 'scientific_name', 'source_taxon_id', 'traits', 'normalized_traits'):
                if row['normalized_payload'].get(field) != data[field]:
                    raise ValueError(f'{name}: {archive} mismatch in {field}')
            rows[name] = dict(row=record['locator']['record_ordinal'], record=row['id'],
                              source=row['source_id'], fields=len(data['traits']))
        if set(rows) != set(matches):
            raise ValueError(f'Incomplete coverage in {archive}')
        checks.append(dict(archive=archive, sha256=digest(path), rows=rows))
    return checks


def public_read(key, suffix):
    url = f'https://viridexa.366001769.workers.dev/api/v1/plants/{int(key)}{suffix}'
    with urlopen(Request(url, headers={'User-Agent':'VIRIDEXA-Deployment-Check/1.0'}), timeout=45) as response:
        return json.load(response)


if __name__ == '__main__':
    result = verify(json.loads((UI / 'showcase-names.json').read_text()), public_read)
    print(json.dumps(result, ensure_ascii=False, indent=2))
