"""Same inputs, identical time windows, equal-evaluation and 60 s baselines."""
import json
import subprocess
from statistics import mean
from reference import ROOT, inside, trace, tracks, verify


def estimate(case, count):
    points = case["track"]
    start = points[0][0]
    step = (points[-1][0]-start) / count
    k = 0
    hit = 0
    for j in range(count):
        t = start + (j+.5)*step
        while points[k+1][0] < t:
            k += 1
        t0, a, b = points[k]
        t1, c, d = points[k+1]
        f = (t-t0)/(t1-t0)
        hit += inside(case["event"], t+case["shift"], a+(c-a)*f,
                      b+((d-b+180) % 360-180)*f, case["height"])
    return hit*step


def summary(rows):
    result = {}
    for key in ["adaptive", "uniform", "minute"]:
        result[key] = dict(
            mae_s=mean(abs(row[key]-row["truth"]) for row in rows),
            max_s=max(abs(row[key]-row["truth"]) for row in rows),
            missed=sum(row["truth"] > 0 and row[key] == 0 for row in rows))
    return result


def main():
    cases = list(tracks())
    reports = json.loads(subprocess.check_output(["node", "cli.mjs", "--batch"],
                         cwd=ROOT, input=json.dumps(cases), text=True, timeout=60))
    rows = []
    for i, (case, report) in enumerate(zip(cases, reports, strict=True)):
        result = report["moving"]
        truth = trace(case, False)
        verify(result, truth, case["track"][0][0]+case["shift"],
               case["track"][-1][0]+case["shift"])
        count = result["evaluations"]
        minutes = (case["track"][-1][0]-case["track"][0][0])//60
        assert case["track"][-1][0]-case["track"][0][0] == 60*minutes
        rows.append(dict(i=i, truth=truth[2], adaptive=(result["low"]+result["high"])/2,
                         uniform=estimate(case, count), minute=estimate(case, minutes),
                         count=count, minute_count=minutes))
    # A sub-second stress case needs its own bracket. A 1 s scan misses it.
    graze = dict(event="2028", height=0, shift=0,
                 track=[[14040, -34.077628, 152.98], [15240, -34.077628, 152.98]])
    def hit(t):
        return inside("2028", t, -34.077628, 152.98, 0)
    assert not hit(14631) and hit(14631.82) and not hit(14632)
    roots = []
    for a,b in [(14631,14631.82),(14631.82,14632)]:
        flag = hit(a)
        for _ in range(36):
            mid=(a+b)/2
            if hit(mid)==flag:
                a=mid
            else:
                b=mid
        roots.append((a+b)/2)
    g = json.loads(subprocess.check_output(["node","cli.mjs","-"],cwd=ROOT,
                   input=json.dumps(graze),text=True))["moving"]
    assert g["low"] <= roots[1]-roots[0] <= g["high"]
    assert estimate(graze,20)==0 and trace(graze,False)[2]==0
    print(json.dumps(dict(summary=summary(rows), graze=dict(roots=roots,
          seconds=roots[1]-roots[0], minute=0, integer_second=0), rows=rows),indent=2))


if __name__ == "__main__":
    main()
