// Run with: gjs -m tests/unit.js
import System from 'system';

import {matchScore, stripKeyword} from '../src/lib/match.js';

let failures = 0;
function check(label, actual, expected) {
    if (actual !== expected) {
        printerr(`FAIL ${label}: got ${actual}, expected ${expected}`);
        failures++;
    }
}

check('accents', matchScore('telech', 'Téléchargements'), 80);
check('word', matchScore('edit', 'Text Editor'), 60);
check('no match', matchScore('zzz', 'Files'), 0);
check('keyword', stripKeyword('Ouvre  Documents', 'open|ouvre'), 'Documents');
check('no keyword', stripKeyword('openoffice', 'open'), null);

print(failures ? `${failures} failure(s)` : 'All tests passed');
System.exit(failures ? 1 : 0);
