# How long is the central phase on a moving track?

The 2028 example gives 273.944–273.946 s in motion and 230.258–230.260 s held at the first point, rounded outwards. The difference depends on the track and observation window. A change of timing can remove the encounter entirely. The demonstration is synthetic. Historical moving observations motivate the question, but no recorded flight is reconstructed.

## Scope and provenance

Eclipse Predictions by Fred Espenak, NASA's GSFC

| Event | Polynomial table | Centre line check | Adopted ΔT |
|---|---|---|---|
| 22 July 2028 | [Elements](https://eclipse.gsfc.nasa.gov/SEbeselm/SEbeselm2001/SE2028Jul22Tbeselm.html) | [Path](https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2028Jul22Tpath.html) | 72.1 s |
| 8 April 2024 | [Elements](https://eclipse.gsfc.nasa.gov/SEbeselm/SEbeselm2001/SE2024Apr08Tbeselm.html) | [Path](https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2024Apr08Tpath.html) | 70.6 s |
| 14 October 2023 | [Elements](https://eclipse.gsfc.nasa.gov/SEbeselm/SEbeselm2001/SE2023Oct14Abeselm.html) | [Path](https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2023Oct14Apath.html) | 70.5 s |

These are static VSOP87/ELP2000-85 predictions. Use each page's own ΔT. Other catalogues and updated estimates can differ. The input contains the numerical coefficients in ascending order, excluding penumbral terms. For tests, count the regular two-minute UT rows from one and take row 6 and every 14th row thereafter. Convert central coordinates from degrees and decimal minutes to signed degrees rounded to six places and duration to seconds. All 21 retained points have model altitude above 15°. No images, HTML or prediction software are bundled.

## Model and error control

The CLI and page share a pure solver in `engine.mjs`. They parse bounded JSON with duplicate-key checks. The plot and its time cursor do not feed into the duration calculation. The CLI can independently replay a page export using the same solver. Test code also uses a separate Python implementation.

Take s as shifted seconds UT, t = (s + ΔT)/3600 − t₀ in hours. Evaluate each event polynomial at t. Set H = μ(t) + east longitude − 1.00273790935 ΔT/240 in degrees and use d(t) as declination. Convert angles to radians in trigonometric functions. Use WGS84 equatorial radius R = 6378.137 km and flattening f = 1/298.257223563. Let h be height in units of R and φ the interpolated latitude.

```text
e² = f(2−f)
N = 1 / sqrt(1−e² sin²φ)
p = (N+h) cosφ
q = ((1−e²)N+h) sinφ
z = p cosH cosd + q sind
X = p sinH − x(t)
Y = q cosd − p cosH sind − y(t)
r = |l₂(t) − z tan f₂|
u = cosφ cosH cosd + sinφ sind
```

Count a time when hypot(X,Y) < r and u > 0. The sign before taking the absolute value distinguishes the two total events from the annular one. The shadow direction approximates the Sun's direction. There is no solar parallax correction, refraction, horizon dip at altitude, topography, lunar limb profile, weather or travel constraint. The model excludes partial phases and clips to the supplied track.

On a straight leg let w be 0.27 plus the absolute latitude and longitude rates in radians per hour, after unwrapping. For a subinterval of length L hours, a scalar second derivative bounded by 20w² gives a linear interpolation error of at most 20(wL)²/8. The code adds 10⁻¹² as a floating-point margin. The following loose estimates are specific to these tables and windows.

* For |t| ≤ 3, |H′| ≤ |longitude rate| + 0.262, |d′| < 0.00027 and |d″| < 0.0000004. The second derivatives of x, y and l₂ each have magnitude below 0.001 per hour squared.
* N ≤ 1.004, |∂N/∂φ| < 0.004 and |∂²N/∂φ²| < 0.008. Thus p and q have magnitudes below 1.01, with first and second derivatives below 1.03w and 1.03w² in magnitude. The sine and cosine factors for H and d have derivative bounds w and 1.01w². Product differentiation gives less than 9.4w² for each three-factor term and 4.2w² for each two-factor term. Their sum plus polynomial curvature stays below 20w². The same estimates apply to u. The radius has no sign change because |l₂| > 0.009 and |z tan f₂| < 0.005.
* The minimum distance along the chord can lie between its endpoints. The maximum is at an endpoint. Compare these extrema against the endpoint radius range with three times the scalar error to cover both the vector norm and radius. Test u separately. This can exclude entire intervals or confirm them inside, even on tracks with many crossings.

Bisect ambiguous intervals down to 1 ms per leaf and merge neighbouring states. Multiple adjacent ambiguous leaves can span more than 1 ms. At 50,000 evaluations per observer further splitting stops. Endpoints on later legs can bring the total to 50,124. Long unresolved intervals set `limited`. Summing inside time and then adding unresolved time yields numerical bounds under the model. Floating-point arithmetic has no formal interval certification. A narrow bracket gives no guarantee about observed contact times.

## Checks and counterexamples

| Check | Failure criterion | Recorded result |
|---|---|---|
| Published static points | Fewer than 15, midpoint offset ≥5 s or duration difference ≥3 s | 21 points, maximum 0.42944 s and 0.19871 s |
| Independent numerical check | Fewer than 120 tracks, wrong state order, missing coverage, reference outside bracket by >1 µs or contact edge error ≥0.03 s | 150 tracks, 386 contacts, maximum edge error 0.000911 s rounded up |
| Repeated crossing stress | p95 ≥500 ms or peak process RSS ≥350 MiB | 30 tracks of 64 waypoints, p95 6.30 ms and 41.99 MiB |
| Browser | Any tested overflow, console warning, failed resource, axe violation or replay mismatch | 1280, 390 and 320 px, 21 scans and 24 replays passed |

The path time is compared with the midpoint of the definite central span. The path duration is compared with the midpoint of the duration bounds. These are checks against published predictions with rounded inputs. They share the same ephemeris assumptions.

`tests/reference.py` builds an Earth-fixed 3D axis and uses a cross product for perpendicular distance. It samples once a second and bisects state changes 32 times. Seed 711287 produces 50 tracks per event with 2–6 waypoints. Of 300 moving and stationary scenarios, 92 had no central passage, 69 began or ended inside and 11 had multiple passages. Categories may overlap. The farthest duration edge differed by 0.00466 s or less. Moving both contact brackets by 0.25 s preserved duration and failed the timing test. The CLI also rejected an export with one boundary moved by 1 s.

### Sampling comparison

The 150 moving tracks use identical windows and inputs on one CPU thread per method. Uniform sampling takes the same number of geometry evaluations as the adaptive moving trace on each case. The cheaper minute test uses one midpoint per minute. Both count complete bins. The adaptive point estimate is the midpoint of the numerical bounds. The comparison controls evaluation count in the uniform test only and makes no equal-runtime claim.

| Method | Mean absolute duration error in s | Maximum in s | Whole events missed |
|---|---:|---:|---:|
| Minute midpoint | 16.73757 | 105.77958 | 0 |
| Uniform midpoint at equal count | 4.63223 | 20.17366 | 0 |
| Adaptive | 0.000192 | 0.001451 | 0 |

The ordinary reference scan can miss a complete subsecond event too. For the separate synthetic 2028 grazing case, both the minute grid and integer seconds return zero. Bracketing around 14631.82 s UT with the independent model gives 0.139198 s, inside the adaptive 0.13790–0.14134 s range. Moving the latitude from −34.077628° to −34.077627° eliminates the encounter. This sensitivity makes the case useful for numerical testing and unsuitable for physical prediction.

### Reproduction and review

See [README](README.md) for commands and [evidence](evidence/) for statistics and per-track results. Benchmarks use seed 404818 and time the two traces together with no warm-up on Linux x64 AMD EPYC 9V74, Node 24.22.3, Python 3.12.14 and Chromium 156.0.8078.79. Synthetic zigzags deliberately exceed practical speeds. Timings vary. Tests include wraparound, ambiguous turns, poles, horizon clipping, short windows, invalid imports and exact JSON replay. Review checked the curvature estimate, work limit, source credits, interval display and replay semantics. Automated mobile viewports and axe checks leave physical devices and assistive technology untested.

The application uses platform APIs only. Development packages are Playwright and its core (Apache-2.0), axe-core (MPL-2.0) and optional fsevents (MIT). No test packages are shipped with the site. Check exported coordinates before sharing.
