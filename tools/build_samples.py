#!/usr/bin/env python3
"""
Build the game's sample pack from CC0 (public domain) recordings on freesound.org.

  python3 tools/build_samples.py

Downloads each source preview once into tools/.cache, cuts the listed regions, trims
silence, fades, normalises, and writes mono 16-bit WAVs to public/samples/ along with
manifest.json (used by the game) and CREDITS.md. Needs ffmpeg and numpy.
Every source listed here was checked to be CC0 on its freesound page.
"""
import json, os, subprocess, urllib.request, wave
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', '.cache')
OUT = os.path.join(ROOT, 'public', 'samples')
SR = 44100

# id: (preview url, title, author)
SOURCES = {
    416843: ('https://cdn.freesound.org/previews/416/416843_8247784-hq.mp3', 'Shouting Yeah.wav', 'tonsil5'),
    340363: ('https://cdn.freesound.org/previews/340/340363_5205523-hq.mp3', 'Male voice "Yeah"', 'deleted_user_5205523'),
    88477: ('https://cdn.freesound.org/previews/88/88477_1254234-hq.mp3', 'ohoh yeh.wav', 'davidou'),
    88446: ('https://cdn.freesound.org/previews/88/88446_1254234-hq.mp3', '28a-voc01.wav', 'davidou'),
    88447: ('https://cdn.freesound.org/previews/88/88447_1254234-hq.mp3', '28a-voc02.wav', 'davidou'),
    345086: ('https://cdn.freesound.org/previews/345/345086_1256155-hq.mp3', 'OH YEAH LOW 4.WAV', 'metrostock99'),
    171261: ('https://cdn.freesound.org/previews/171/171261_2597316-hq.mp3', 'Oh yeah', 'ImKoryu'),
    448705: ('https://cdn.freesound.org/previews/448/448705_7048224-hq.mp3', 'hey hey hey yeah.wav', 'ellenmentor'),
    529817: ('https://cdn.freesound.org/previews/529/529817_10761583-hq.mp3', "Let's Go (male)", 'dastudiospr'),
    132685: ('https://cdn.freesound.org/previews/132/132685_2424331-hq.mp3', 'lets go.wav', 'ashjenx'),
    557126: ('https://cdn.freesound.org/previews/557/557126_11472815-hq.mp3', 'ManlyVoiceAlright.wav', 'melisandepope'),
    341488: ('https://cdn.freesound.org/previews/341/341488_1400623-hq.mp3', 'Woo Hoo', 'Rocotilos'),
    161340: ('https://cdn.freesound.org/previews/161/161340_71257-hq.mp3', 'US Military Soldier Shouting "Whoo!"', 'qubodup'),
    817609: ('https://cdn.freesound.org/previews/817/817609_2520418-hq.mp3', 'Beautiful Soul Woman Vocal Shots', 'CVLTIV8R'),
    184280: ('https://cdn.freesound.org/previews/184/184280_1038806-hq.mp3', 'Scat-05 (fast happy)', 'unfa'),
    456121: ('https://cdn.freesound.org/previews/456/456121_997039-hq.mp3', 'Sound library for scratching (100 BPM)', 'Bronxio'),
    369673: ('https://cdn.freesound.org/previews/369/369673_6373431-hq.mp3', 'Record Scratches.wav', 'filmsndfx'),
    43404: ('https://cdn.freesound.org/previews/43/43404_465423-hq.mp3', 'record_scratch.wav', 'simkiott'),
    221568: ('https://cdn.freesound.org/previews/221/221568_1282865-hq.mp3', 'cheering and clapping crowd 1', 'AlaskaRobotics'),
    585466: ('https://cdn.freesound.org/previews/585/585466_8705222-hq.mp3', 'funky breakbeat loop - 1 bar - 120 bpm', 'Liquid_Tribal'),
    242967: ('https://cdn.freesound.org/previews/242/242967_997039-hq.mp3', "Drumloop The 'Bigbeat a 100' - 4 bar - 100 BPM", 'Bronxio'),
    400707: ('https://cdn.freesound.org/previews/400/400707_1126957-hq.mp3', 'Subby Kick Drum', 'Mattc90'),
    422679: ('https://cdn.freesound.org/previews/422/422679_1954411-hq.mp3', "80's Power Snare", 'YellowTree'),
}

# name: (source id, start s, end s, options)
#   kind: 'shot' (trim + fade), 'loop' (exact length, no trim), root: MIDI note for pitched vocals
CUTS = {
    # --- shouts
    'yeah':      (416843, 0.05, 0.75, {}),
    'yeah2':     (340363, 0.0, 1.5, {}),
    'ohyeah':    (88477, 0.0, 1.25, {}),
    'ohyeahLow': (345086, 0.08, 1.1, {}),
    'ohyeah3':   (171261, 2.65, 4.3, {}),
    'heyF':      (448705, 0.6, 0.93, {}),
    'heyF2':     (448705, 0.92, 1.32, {}),
    'heyFLong':  (448705, 1.36, 2.05, {'root': 63}),
    'letsgo':    (529817, 0.28, 1.0, {}),
    'letsgo2':   (132685, 0.03, 1.0, {}),
    'alright':   (557126, 0.03, 1.05, {}),
    'woohoo':    (341488, 0.1, 1.05, {}),
    'whoo':      (161340, 0.0, 0.65, {}),
    # --- sung / soul
    'ahSung':    (88446, 0.0, 2.9, {'root': 72}),
    'ahYes':     (88447, 0.0, 1.0, {'root': 67}),
    'soulA':     (817609, 0.0, 4.25, {'root': 59}),
    'soulAh':    (817609, 6.8, 9.95, {'root': 65}),
    'soulC':     (817609, 13.55, 15.8, {'root': 69}),
    'soulBb':    (817609, 19.5, 23.2, {'root': 58}),
    # --- scat chops
    'scatDoom':  (184280, 1.36, 1.64, {'root': 46}),
    'scatDoom4': (184280, 1.36, 2.7, {}),
    'scatBomb':  (184280, 3.72, 4.4, {}),
    'scatDa':    (184280, 23.38, 23.85, {'root': 52}),
    'scatDoo':   (184280, 15.45, 17.25, {}),
    'scatBap':   (184280, 35.45, 35.95, {'root': 51}),
    'scatBam':   (184280, 17.55, 18.2, {}),
    # --- scratch phrases + scratches
    'ahh':       (456121, 3.05, 3.38, {}),
    'ahYeah':    (456121, 3.05, 4.05, {}),
    'fresh':     (456121, 14.5, 15.3, {}),
    'ohMyGod':   (456121, 11.5, 12.45, {}),
    'scr1':      (369673, 0.38, 0.75, {}),
    'scr2':      (369673, 2.68, 3.28, {}),
    'scr3':      (369673, 5.22, 5.75, {}),
    'scr4':      (369673, 12.2, 12.4, {}),
    'scr5':      (369673, 16.75, 17.65, {}),
    'scrRec':    (43404, 0.1, 0.98, {}),
    # --- crowd
    'crowd':     (221568, 0.5, 5.5, {'fadeOut': 1.5}),
    # --- drums
    'brkFunk':   (585466, 0.0, 2.0, {'kind': 'loop', 'bpm': 120, 'bars': 1}),
    'brkBig':    (242967, 0.0, 9.6, {'kind': 'loop', 'bpm': 100, 'bars': 4}),
    'kickReal':  (400707, 0.0, 0.5, {}),
    'snareReal': (422679, 0.0, 0.7, {}),
}


def fetch(i):
    os.makedirs(CACHE, exist_ok=True)
    mp3 = os.path.join(CACHE, f'{i}.mp3')
    if not os.path.exists(mp3) or os.path.getsize(mp3) == 0:
        url = SOURCES[i][0]
        print('download', i, url)
        data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
        open(mp3, 'wb').write(data)
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', mp3, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def envelope(x, hop=128):
    n = max(1, len(x) // hop)
    return np.array([np.sqrt(np.mean(x[k * hop:(k + 1) * hop] ** 2) + 1e-12) for k in range(n)]), hop


def cut(x, a, b, opt):
    seg = x[int(a * SR):int(b * SR)].astype(np.float64)
    if opt.get('kind') == 'loop':
        want = int(round(opt['bars'] * 4 * 60 / opt['bpm'] * SR))
        seg = np.pad(seg, (0, max(0, want - len(seg))))[:want]
        f = int(0.001 * SR)
        seg[-f:] *= np.linspace(1, 0, f)
    else:
        env, hop = envelope(seg)
        pk = env.max()
        on = np.where(env > pk * 0.05)[0]
        s = max(0, on[0] * hop - int(0.004 * SR))
        e = min(len(seg), (np.where(env > pk * 0.02)[0][-1] + 1) * hop + int(0.03 * SR))
        seg = seg[s:e]
        fi = int(0.002 * SR)
        seg[:fi] *= np.linspace(0, 1, fi)
        fo = int(opt.get('fadeOut', 0.03) * SR)
        fo = min(fo, len(seg) // 2)
        seg[-fo:] *= np.linspace(1, 0, fo) ** 1.5
    pk = np.abs(seg).max()
    if pk > 0: seg *= 0.89 / pk
    return seg


def write_wav(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


def main():
    os.makedirs(OUT, exist_ok=True)
    cache = {}
    manifest = {}
    for name, (sid, a, b, opt) in CUTS.items():
        if sid not in cache: cache[sid] = fetch(sid)
        seg = cut(cache[sid], a, b, opt)
        write_wav(os.path.join(OUT, f'{name}.wav'), seg)
        entry = {'file': f'{name}.wav', 'dur': round(len(seg) / SR, 3)}
        for k in ('root', 'bpm', 'bars'):
            if k in opt: entry[k] = opt[k]
        manifest[name] = entry
        print(f'{name:10s} {len(seg) / SR:5.2f}s  <- {sid}')
    json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
    with open(os.path.join(OUT, 'CREDITS.md'), 'w') as f:
        f.write('# Sample credits\n\nAll recordings below are released under CC0 1.0 (public domain) on freesound.org.\n'
                'Credit is not required but is given with thanks.\n\n')
        for sid, (url, title, author) in SOURCES.items():
            f.write(f'- "{title}" by {author} — https://freesound.org/s/{sid}/\n')


if __name__ == '__main__':
    main()
