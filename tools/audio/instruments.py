"""Fetch the individual public domain takes used by tapes.py for offline rendering."""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import sys
from urllib.parse import quote
from urllib.request import urlopen


def download(instruments, root):
    root.mkdir(exist_ok=True, parents=True)
    def fetch(row):
        repo, filename, sha, length = row
        at = instruments['projects'][repo]
        url = 'https://raw.githubusercontent.com/sgossner/'+repo+'/'+at+'/'+quote(filename)
        dest = root/(sha+'.wav')
        for attempt in range(3):
            try:
                data = dest.read_bytes() if dest.exists() else urlopen(url, timeout=35).read()
                if len(data) != length or hashlib.sha1(('blob %s\0' % length).encode()+data).hexdigest() != sha:
                    raise ValueError('Check source '+filename)
                if not dest.exists():
                    dest.write_bytes(data)
                return
            except (OSError, ValueError) as exc:
                if attempt == 2:
                    print('Failed', filename, str(exc))
                    return 1
    rows = [v for section in instruments['samples'].values() for v in section.values()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as jobs:
        failed = sum(bool(x) for x in jobs.map(fetch, rows))
    print(len(rows)-failed, 'verified samples and', failed, 'failures')
    if failed:
        raise SystemExit(1)


if __name__ == '__main__':
    download(json.loads(Path(__file__).with_name('instruments.json').read_text()), Path(sys.argv[1]))
