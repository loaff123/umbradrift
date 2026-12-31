"""Independent 3D eclipse check using one-second sampling and bisection.

The two implementations share event coefficients and model assumptions.
The dense reference targets ordinary crossings. It cannot exclude an event
that starts and ends between samples, or resolve exact tangency.
"""
import json
import random
import subprocess
from collections import Counter
from copy import deepcopy
from functools import lru_cache
from math import cos, hypot, radians, sin, sqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ELEMENTS = json.loads((ROOT / "elements.json").read_text())
SEED = 711287
# Approximate greatest-eclipse UT seconds and locations, for simulation only.
ANCHORS = {"2023": (64770, 11.37, -83.10), "2024": (65838, 25.29, -104.14),
           "2028": (10527, -15.57, 126.71)}
E2 = 1 - (1 - 1 / 298.257223563)**2  # WGS84
EPS = 1e-6  # seconds


def tracks():
    rng = random.Random(SEED)
    for event, (centre, lat, lon) in ANCHORS.items():
        for k in range(50):
            shift = rng.randint(-1800, 1800)
            height = rng.randint(0, 20000)
            n = rng.randint(2, 6)
            a, b = centre - 480, centre + 480
            if k % 10 == 0:
                a = centre - 60  # begin inside for some tracks
            if k % 10 == 1:
                b = centre + 60  # end inside
            offset = rng.uniform(-1.7, 1.7) if k % 10 > 1 else 0
            if k % 10 == 2:
                offset = 4.0
            speed = rng.uniform(-.0025, .0025)
            drift = rng.uniform(-.0025, .0025)
            track = []
            for j in range(n):
                t = a + round((b-a)*j/(n-1))
                x = lat + offset + drift*(t-centre) + rng.uniform(-.12, .12)
                y = lon + speed*(t-centre) + rng.uniform(-.12, .12)
                if k % 10 == 3:
                    # Deliberately fast zigzags to exercise repeated contacts.
                    x = lat + 1.8*(-1)**j
                    y = lon + .005*(t-centre)
                track.append([t-shift, round(x, 6), round(y, 6)])
            yield dict(event=event, shift=shift, height=height, track=track)


@lru_cache(maxsize=8192)
def shadow(event, ut):
    e = ELEMENTS[event]
    t = (ut + e["dt"])/3600 - e["t0"]

    def poly(key):
        return sum(coeff*t**i for i, coeff in enumerate(e[key]))

    h = radians(poly("mu") - e["dt"]*1.00273790935/240)
    d = radians(poly("d"))
    # Shadow axis and two perpendicular basis vectors in Earth-fixed XYZ.
    axis = cos(d)*cos(h), -cos(d)*sin(h), sin(d)
    east = sin(h), cos(h), 0
    north = -sin(d)*cos(h), sin(d)*sin(h), cos(d)
    x, y = poly("x"), poly("y")
    foot = tuple(x*u + y*v for u, v in zip(east, north))
    return axis, foot, poly("l2"), e["tan"]


def inside(event, ut, lat, lon, height):
    (a, b, c), (fx, fy, fz), l2, slope = shadow(event, ut)
    p, q = radians(lat), radians(lon)
    u, v, w = cos(p)*cos(q), cos(p)*sin(q), sin(p)
    if a*u + b*v + c*w <= 0:
        return False
    r = 1 / sqrt(1 - E2*w*w)
    h = height / 6378137
    # Displacement from the shadow-axis foot, in Earth equatorial radii.
    x, y, z = (r+h)*u - fx, (r+h)*v - fy, ((1-E2)*r+h)*w - fz
    distance = hypot(y*c-z*b, z*a-x*c, x*b-y*a)
    radius = abs(l2 - slope*(x*a+y*b+z*c))
    return distance < radius


def trace(case, fixed):
    track = case["track"]
    shift = case["shift"]
    labels, contacts = [], []
    for (t0, p0, q0), (t1, p1, q1) in zip(track, track[1:]):
        def state(t):
            if fixed:
                lat, lon = track[0][1:]
            else:
                f = (t-t0)/(t1-t0)
                lat = p0 + (p1-p0)*f
                lon = q0 + ((q1-q0+180) % 360 - 180)*f
            return "in" if inside(case["event"], t+shift, lat, lon, case["height"]) else "out"

        if not labels:
            labels.append(state(t0))
        for t in range(t0+1, t1+1):
            label = state(t)
            if label == labels[-1]:
                continue
            lo, hi = t-1, t
            for _ in range(32):
                mid = (lo+hi)/2
                if state(mid) == label:
                    hi = mid
                else:
                    lo = mid
            contacts.append((lo+hi)/2+shift)
            labels.append(label)
    times = [track[0][0]+shift, *contacts, track[-1][0]+shift]
    duration = sum(b-a for a, b, label in zip(times, times[1:], labels) if label == "in")
    return labels, contacts, duration


def verify(result, truth, start, finish):
    labels, contacts, duration = truth
    spans = result["spans"]
    certain = [s for s in spans if s[2] != "uncertain"]
    assert [s[2] for s in certain] == labels
    cursor, low, high = start, 0, 0
    for a, b, label in spans:
        assert a == cursor and b > a and label in ("in", "out", "uncertain")
        low += (b-a) if label == "in" else 0
        high += (b-a) if label != "out" else 0
        cursor = b
    assert cursor == finish
    assert abs(result["low"]-low) < EPS and abs(result["high"]-high) < EPS
    assert low-EPS <= duration <= high+EPS
    errors = []
    for left, right, contact in zip(certain, certain[1:], contacts):
        a, b = left[1], right[0]
        assert a-EPS <= contact <= b+EPS
        errors.append(max(abs(contact-a), abs(contact-b)))
    assert max(errors, default=0) < .03
    return max(errors, default=0), max(abs(duration-low), abs(duration-high))


def main():
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    cases = list(tracks())
    output = subprocess.run(["node", "cli.mjs", "--batch"], cwd=ROOT, text=True,
                            input=json.dumps(cases), stdout=subprocess.PIPE,
                            check=True, timeout=90)
    stats = Counter()
    worst_contact = worst_duration = 0
    for index, (case, report) in enumerate(zip(cases, json.loads(output.stdout), strict=True)):
        assert report["input"] == case
        assert report["kind"] == ("annular" if case["event"] == "2023" else "total")
        a = case["track"][0][0] + case["shift"]
        b = case["track"][-1][0] + case["shift"]
        for key in ["moving", "fixed"]:
            truth = trace(case, key == "fixed")
            try:
                contact, duration = verify(report[key], truth, a, b)
            except AssertionError as err:
                raise AssertionError((index, case, key, report[key], truth)) from err
            worst_contact = max(worst_contact, contact)
            worst_duration = max(worst_duration, duration)
            stats[key+"_contacts"] += len(truth[1])
            stats["misses"] += not truth[2]
            stats["multiple_passages"] += truth[0].count("in") > 1
            stats["clipped"] += "in" in (truth[0][0], truth[0][-1])
            if len(truth[1]) == 2 and not stats["rejected_mutations"]:
                # Shift both contact brackets without changing their durations.
                broken = deepcopy(report[key])
                for s in broken["spans"]:
                    if s[0] != a:
                        s[0] += 0.25
                    if s[1] != b:
                        s[1] += 0.25
                try:
                    verify(broken, truth, a, b)
                except AssertionError:
                    stats["rejected_mutations"] += 1
    assert stats["rejected_mutations"] and stats["multiple_passages"] and stats["misses"]
    assert stats["clipped"] and stats["moving_contacts"] >= 100
    print(json.dumps(dict(seed=SEED, tracks=len(cases), scenarios=2*len(cases),
                          max_contact_edge_error_s=round(worst_contact, 8),
                          max_duration_edge_error_s=round(worst_duration, 8),
                          **stats), sort_keys=True))


if __name__ == "__main__":
    main()
