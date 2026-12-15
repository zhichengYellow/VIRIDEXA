"""Read-only cross-check of showcase binomials. No publication or review writes."""
import collections
import hashlib
import json
from pathlib import Path
import re
import sys
import zipfile

import openpyxl

ROOT = Path(__file__).resolve().parents[2]
UI = ROOT / 'apps/web/src/ui'


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def china(path, targets):
    matches = collections.defaultdict(list)
    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    try:
        for sheet in book:
            rows = sheet.iter_rows(values_only=True)
            header = list(next(rows))
            position = header.index('拉丁名')
            for line, values in enumerate(rows, 2):
                if values[position] not in targets:
                    continue
                row = dict(zip(header, values))
                if (row['界'], row['等级'], row['名称状态'], row['种']) != (
                    'Plantae', '种', '接受名', row['拉丁名']
                ):
                    continue
                if not row['中文名'] or not row['code']:
                    raise ValueError('Incomplete accepted name')
                matches[row['拉丁名']].append(dict(name=row['中文名'], code=row['code'],
                                                    sheet=sheet.title, row=line))
    finally:
        book.close()
    return matches


def wfo(path, targets):
    matches = collections.defaultdict(list)
    names = {}
    with zipfile.ZipFile(path) as archive:
        with archive.open('name.tsv') as stream:
            header = next(stream).split(b'\t')
            if header[3:6] != [b'scientificName', b'authorship', b'rank']:
                raise ValueError('Unexpected WFO name schema')
            for line in stream:
                fields = line.split(b'\t')
                if len(fields) < 6 or fields[5] != b'species':
                    continue
                name = fields[3].strip(b'"').decode()
                if name in targets:
                    names[fields[0]] = name, fields[4].decode().strip('"')
        with archive.open('taxon.tsv') as stream:
            if next(stream).split(b'\t')[2] != b'nameID':
                raise ValueError('Unexpected WFO taxon schema')
            for line in stream:
                fields = line.split(b'\t')
                if len(fields) < 3 or fields[2] not in names:
                    continue
                name, author = names[fields[2]]
                taxon = fields[0].decode()
                if not re.fullmatch(r'wfo-\d+', taxon) or not author:
                    raise ValueError('Incomplete WFO taxon')
                matches[name].append(dict(wfo=taxon, author=author))
    return matches


def check():
    crops = json.loads((UI / 'showcase-crops.json').read_text())
    targets = {crop['species'] for crop in crops}
    if len(targets) != len(crops) or len({c['id'] for c in crops}) != len(crops):
        raise ValueError('Duplicate showcase identity')
    workbook, = (ROOT / 'data/raw/sp2000').glob('*COL2022*.xlsx')
    archive = ROOT / 'data/raw/wfo/wfo_plantlist_2026-06.zip'
    national, world = china(workbook, targets), wfo(archive, targets)
    entries = []
    for crop in crops:
        name = crop['species']
        if len(national[name]) != 1 or len(world[name]) != 1:
            raise ValueError(f'{name}: missing or ambiguous accepted species')
        entries.append(dict(id=crop['id'], species=name, **national[name][0], **world[name][0]))
    return dict(colSha256=digest(workbook), wfoSha256=digest(archive),
                wfoVersion='2026-06', entries=entries)


if __name__ == '__main__':
    result = check()
    if '--check' in sys.argv:
        if result != json.loads((UI / 'showcase-names.json').read_text()):
            raise SystemExit('Showcase source records changed. Recheck before release.')
        print(len(result['entries']), 'exact source matches')
    else:
        print(json.dumps(result, ensure_ascii=False, indent=2))
