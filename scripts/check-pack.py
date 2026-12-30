#!/usr/bin/env python3
"""Checks a packed extension against the review rules of extensions.gnome.org.

Usage: scripts/check-pack.py ZIP
Exits with 1 on an error; warnings do not stop the build.
"""
import json
import re
import sys
import zipfile
from xml.etree import ElementTree

errors, warnings = [], []

with zipfile.ZipFile(sys.argv[1]) as archive:
    files = {name: archive.read(name) for name in archive.namelist()
             if not name.endswith('/')}

# Content: what must be there, and what a reviewer refuses.
for name in ('extension.js', 'metadata.json', 'LICENSE'):
    if name not in files:
        errors.append(f'missing {name}')
for name in files:
    if re.search(r'(\.po|\.pot|\.sh|\.py|gschemas\.compiled)$', name):
        errors.append(f'{name} must not be shipped')

# Processes do not mix: GTK for the preferences, St and friends for the Shell.
sources = {name: data.decode() for name, data in files.items() if name.endswith('.js')}
for name, source in sources.items():
    banned = 'St|Clutter|Meta|Shell' if name == 'prefs.js' else 'Gtk|Gdk|Adw'
    for module in re.findall(rf"from 'gi://({banned})\b", source):
        errors.append(f'{name} must not import {module}')

metadata = json.loads(files.get('metadata.json', b'{}'))
for key in ('uuid', 'name', 'description', 'shell-version'):
    if not metadata.get(key):
        errors.append(f'metadata.json: "{key}" is missing')
if not metadata.get('url'):
    warnings.append('metadata.json: no "url" of a repository to report problems to')

# Clipboard rules: declared in the description, no default shortcut.
if any('St.Clipboard' in source for source in sources.values()):
    if 'clipboard' not in metadata.get('description', '').lower():
        errors.append('metadata.json: the description must mention the clipboard')

schemas = [name for name in files if name.endswith('.gschema.xml')]
if metadata.get('settings-schema') and not schemas:
    errors.append('the settings schema is missing')
for name in schemas:
    for key in ElementTree.fromstring(files[name]).iter('key'):
        default = ''.join(key.find('default').itertext()).strip()
        if 'clipboard' in key.get('name') and key.get('type') == 'as' and default != '[]':
            errors.append(f'{key.get("name")}: clipboard shortcuts must be empty by default')

for message in warnings:
    print(f'warning: {message}')
for message in errors:
    print(f'error: {message}')
print(f'{len(files)} files checked, {len(errors)} error(s), {len(warnings)} warning(s)')
sys.exit(1 if errors else 0)
